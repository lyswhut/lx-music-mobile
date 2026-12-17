import { useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import { PLAYBACK_SOURCE_ORDER } from '@/config/constant'
import { measureAndStoreOfflineLoudness } from '@/core/player/loudness'
import { getCurrentPlayback } from '@/plugins/player/playList'
import { getData, saveData } from '@/plugins/storage'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { downloadFile, existsFile, mkdir, moveFile, privateStorageDirectoryPath, stat, stopDownload, temporaryDirectoryPath, unlink } from '@/utils/fs'
import { publishMusic, savedMusicFormat } from '@/utils/nativeModules/utils'
import { checkWifiConnected } from '@/utils/network'
import { assertApiSupport, toMD5, toast } from '@/utils/tools'
import { IkunQueue, usesIkun } from './ikun'
import { getLyricInfo, getMusicUrl, getPicUrl } from './online'
import { getTrackQualities } from './utils'

type Song = LX.Music.MusicInfoOnline
interface SavedSong {
  song: Song
  uri: string
  picPath?: string
  size?: number
}

type DownloadResult = 'success' | 'skipped' | 'failed'
type FailureReason = 'no_source' | 'timeout' | 'preview' | 'wifi' | 'unknown'
interface OfflineQueue {
  active: Song[]
  pending: Song[]
  failed: Song[]
  completed: number
  total: number
  progress: number
  activeProgress: Record<string, number>
  failedReasons: Record<string, FailureReason>
}

interface Job {
  song: Song
  progress: number
  downloadId?: number
  publishing?: boolean
  resolve: (result: DownloadResult) => void
}

const key = 'library.downloads'
const coverDirectory = `${privateStorageDirectoryPath}/offline_covers`
const saved = new Map<string, SavedSong>()
const jobs = new Set<string>()
const active = new Set<Job>()
const pending: Job[] = []
const failed = new Map<string, { song: Song, reason: FailureReason }>()
let wifiTipShown = false
let transferId = 0
let completed = 0
let queue: OfflineQueue = { active: [], pending: [], failed: [], completed, total: 0, progress: 0, activeProgress: {}, failedReasons: {} }
const listeners = new Set<() => void>()
let snapshot = { songs: [] as Song[], pending: 0, progress: 0, activeSongs: [] as Song[], failedSongs: queue.failed, totalBytes: 0 }
const notify = (changes: Partial<typeof snapshot> = {}) => {
  snapshot = { ...snapshot, ...changes, pending: jobs.size, progress: queue.progress, failedSongs: queue.failed }
  listeners.forEach(listener => { listener() })
}
const updateList = () => {
  const songs: Song[] = []
  let totalBytes = 0
  for (const { song, size } of saved.values()) {
    songs.push(song)
    if (size != null && Number.isSafeInteger(size) && size > 0) totalBytes += size
  }
  notify({ songs: songs.reverse(), totalBytes })
}
// saveData replaces the entire (possibly chunked) index. Only serialize the writes.
let indexWrite = Promise.resolve()
const saveIndex = async() => {
  const write = async() => saveData(key, [...saved.values()])
  indexWrite = indexWrite.then(write, write)
  return indexWrite
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const useDownloads = () => useSyncExternalStore(subscribe, () => snapshot)
export const getDownloadedSongs = () => snapshot.songs
export const useDownloadedSongs = () => useSyncExternalStore(subscribe, getDownloadedSongs)
export const useOfflineQueue = () => useSyncExternalStore(subscribe, () => queue)
export const hasDownload = (id: string) => saved.has(id)

export const initDownloads = async() => {
  const entries = await getData<SavedSong[]>(key)
  if (entries == null) return
  for (const entry of entries) {
    if (!entry?.song?.id || entry.song.meta?.songId == null) continue
    if (Platform.OS == 'ios') {
      // An update can move the app container. Only restore files published in Documents/Music.
      const name = /^file:\/\/.*\/Documents\/Music\/([^/?#]+)$/.exec(entry.uri)?.[1]
      if (!name || /%2f/i.test(name)) continue
      const uri = `file://${privateStorageDirectoryPath}/Music/${name}`
      if (entry.uri != uri && entry.picPath) {
        entry.picPath = `${coverDirectory}/${toMD5(entry.song.id)}.jpg`
        entry.song.meta.picUrl = `file://${entry.picPath}`
      }
      entry.uri = uri
    } else if (!/^(content:\/\/media\/|file:\/\/)/.test(entry.uri)) continue
    saved.set(entry.song.id, entry)
  }
  updateList()
}

export interface OfflineTrack {
  uri: string
  format: string
}

const removeEntries = async(entries: SavedSong[]) => {
  const covers = new Set<string>()
  let count = 0
  for (const entry of entries) {
    const { song, picPath } = entry
    if (saved.get(song.id) != entry) continue
    saved.delete(song.id)
    count++
    if (typeof picPath == 'string' && picPath.slice(0, picPath.lastIndexOf('/')) == coverDirectory && picPath.endsWith('.jpg')) covers.add(picPath)
  }
  if (!count) return 0
  updateList()
  await saveIndex()
  for (const { picPath } of saved.values()) {
    if (picPath) covers.delete(picPath)
  }
  for (const path of covers) {
    if (await existsFile(path)) await unlink(path)
  }
  return count
}

export const removeOfflineSong = async(id: string) => {
  const entry = saved.get(id)
  if (!entry) return
  await removeEntries([entry])
  // MediaStore files belong to the user's public music library. Only unlink private files.
  if (!entry.uri.startsWith('file://')) return
  if (Platform.OS == 'ios' && !await existsFile(entry.uri)) return
  if ((await stat(entry.uri)).isFile) await unlink(entry.uri)
}

export const cleanInvalidOfflineSongs = async() => {
  const invalid: SavedSong[] = []
  for (const entry of [...saved.values()]) {
    const format = await savedMusicFormat(entry.uri).catch((error: Error) => {
      if (error.message.startsWith('Unsupported audio format:')) return null
      throw error
    })
    if (!format) invalid.push(entry)
  }
  return removeEntries(invalid)
}

// Files in Music can also be removed by a file manager.
export const getOfflineTrack = async(id: string): Promise<OfflineTrack | null> => {
  const entry = saved.get(id)
  if (!entry) return null
  const format = await savedMusicFormat(entry.uri)
  if (saved.get(id) != entry) return null
  if (format) return { uri: entry.uri, format }
  await removeEntries([entry])
  return null
}

export const downloadLabel = (id: string) => {
  if (jobs.has(id)) return global.i18n.t('music_saving')
  return global.i18n.t(saved.has(id) ? 'music_saved' : 'music_save')
}

const sourceUrl = async(song: Song) => {
  const preference = settingState.setting['download.quality']
  let quality: LX.Quality | undefined
  if (preference == 'follow') {
    const playing = playerState.playMusicInfo
    if (playing.musicInfo?.id == song.id) {
      const playback = await getCurrentPlayback(song.id)
      if (playback && /^https?:\/\//i.test(playback.url)) return playback.url
      quality = playing.quality?.type
    }
  } else {
    const available = getTrackQualities(song, global.lx.qualityList, [])
    quality = available.includes(preference) ? preference : available[available.length - 1] ?? preference
  }
  if (!usesIkun()) return getMusicUrl({ musicInfo: song, isRefresh: true, quality })
  let stream = await new IkunQueue(song, quality, 'download').next()
  if (!stream && preference != 'follow') stream = await new IkunQueue(song, undefined, 'download').next()
  if (!stream) throw new Error('No usable source')
  return stream.url
}

const saveCover = async(song: Song, safeId: string) => {
  const picPath = `${coverDirectory}/${safeId}.jpg`
  if (await existsFile(picPath)) return picPath
  const url = await getPicUrl({ musicInfo: song, isRefresh: false })
  if (!await existsFile(coverDirectory)) await mkdir(coverDirectory)
  const tmp = picPath + '.part'
  try {
    const result = await downloadFile(url, tmp, { connectionTimeout: 10000, readTimeout: 15000 }).promise
    if (result.statusCode != 200 || !result.bytesWritten) throw new Error(`Invalid artwork (${result.statusCode})`)
    await moveFile(tmp, picPath)
    if (!await existsFile(picPath)) throw new Error('Cannot save offline artwork')
    return picPath
  } finally {
    if (await existsFile(tmp)) await unlink(tmp)
  }
}

const getProgress = (total: number) => {
  let progress = completed * 100
  for (const job of active) progress += job.progress
  return total ? Math.floor(progress / total) : 0
}

const updateProgress = (job: Job, progress: number) => {
  if (job.progress == progress) return
  job.progress = progress
  queue = { ...queue, activeProgress: { ...queue.activeProgress, [job.song.id]: progress }, progress: getProgress(queue.total) }
  notify()
}

const saveSong = async(job: Job): Promise<'success' | 'skipped' | 'wifi'> => {
  const { song } = job
  if (await getOfflineTrack(song.id)) {
    // A previous attempt may have published the audio but failed to write its index.
    await indexWrite.catch(saveIndex)
    return 'skipped'
  }
  if (!active.has(job)) return 'skipped'
  if (settingState.setting['download.wifiOnly']) {
    const wifi = await checkWifiConnected()
    if (!active.has(job)) return 'skipped'
    if (!wifi) return 'wifi'
  }
  const url = await sourceUrl(song)
  if (!active.has(job)) return 'skipped'
  if (!/^https?:\/\//i.test(url)) throw new Error('Invalid download URL')
  const safeId = toMD5(song.id)
  // A cancelled transfer may still be cleaning up when the same song is queued again.
  const tmp = `yuyin-${safeId}-${++transferId}.part`
  const path = `${temporaryDirectoryPath}/${tmp}`
  let length = 0
  try {
    const transfer = downloadFile(url, path, {
      connectionTimeout: 15000,
      readTimeout: 30000,
      progressInterval: 350,
      begin: response => { length = response.contentLength },
      progress: ({ bytesWritten, contentLength }) => {
        if (!active.has(job) || contentLength <= 0 || job.publishing) return
        updateProgress(job, Math.min(99, Math.floor(bytesWritten * 100 / contentLength)))
      },
    })
    job.downloadId = transfer.jobId
    const result = await transfer.promise
    if (!active.has(job)) return 'skipped'
    if (result.statusCode != 200 || !result.bytesWritten || (length > 0 && result.bytesWritten != length)) {
      throw new Error(`Incomplete download (${result.statusCode})`)
    }
    const duration = song.interval ? song.interval.split(':').reduce((time, part) => time * 60 + Number(part), 0) : 0
    const seconds = Number.isFinite(duration) && duration > 0 ? duration : 0
    job.publishing = true
    const uri = await publishMusic(tmp, song.name, song.singer, song.meta.albumName, seconds)
    updateProgress(job, 100)
    // Artwork and synchronized lyrics are optional. Keep playable audio if either is unavailable.
    const [cover, lyrics] = await Promise.allSettled([
      saveCover(song, safeId),
      getLyricInfo({ musicInfo: song, isRefresh: false }),
    ])
    const offlineSong = { ...song }
    if (cover.status == 'fulfilled') offlineSong.meta = { ...song.meta, picUrl: 'file://' + cover.value }
    else console.warn('Offline artwork unavailable', cover.reason)
    if (lyrics.status == 'rejected') console.warn('Offline lyrics unavailable', lyrics.reason)
    saved.set(song.id, { song: offlineSong, uri, size: result.bytesWritten, picPath: cover.status == 'fulfilled' ? cover.value : undefined })
    updateList()
    await saveIndex()
    void measureAndStoreOfflineLoudness(song.id, uri).catch(error => { console.warn('Offline loudness unavailable', error) })
    return 'success'
  } finally {
    if (await existsFile(path)) await unlink(path)
  }
}

const failureReason = (error: unknown): FailureReason => {
  const message = error instanceof Error ? error.message : String(error)
  if (/Incomplete or invalid audio/i.test(message)) return 'preview'
  if (/timed?\s*out|超时|逾時/i.test(message)) return 'timeout'
  if (/wi-?fi/i.test(message)) return 'wifi'
  if (/no (?:usable |available |playable )?source|source (?:init failed|not found|unavailable)|invalid download URL|[无無](?:可用)?音源/i.test(message) ||
    message == global.i18n.t('toggle_source_failed')) return 'no_source'
  return 'unknown'
}

const run = async(job: Job) => {
  const result = await saveSong(job).catch((error: unknown) => {
    if (active.has(job)) console.warn('Music download failed', error)
    return failureReason(error)
  })
  if (!active.delete(job)) return
  jobs.delete(job.song.id)
  if (result == 'success' || result == 'skipped') {
    completed++
    job.resolve(result)
  } else {
    failed.set(job.song.id, { song: job.song, reason: result })
    if (result == 'wifi' && !wifiTipShown) {
      wifiTipShown = true
      toast(global.i18n.t('download_wifi_only_tip'))
    }
    job.resolve('failed')
  }
  pump()
}

const pump = () => {
  while (active.size < 2 && pending.length) {
    const job = pending.shift()!
    active.add(job)
    void run(job)
  }
  const total = completed + jobs.size + failed.size
  queue = {
    active: Array.from(active, job => job.song),
    pending: pending.map(job => job.song),
    failed: Array.from(failed.values(), item => item.song),
    activeProgress: Object.fromEntries(Array.from(active, job => [job.song.id, job.progress])),
    failedReasons: Object.fromEntries(Array.from(failed, ([id, item]) => [id, item.reason])),
    completed,
    total,
    progress: getProgress(total),
  }
  notify({ activeSongs: [...queue.active, ...queue.pending] })
}

export const enqueueOfflineBatch = async(songs: Song[]) => {
  if (!jobs.size) wifiTipShown = false
  if (!jobs.size && !failed.size) completed = 0
  const batch = songs.map(async(song): Promise<DownloadResult> => {
    if (jobs.has(song.id)) return 'skipped'
    jobs.add(song.id)
    failed.delete(song.id)
    return new Promise<DownloadResult>(resolve => { pending.push({ song, progress: 0, resolve }) })
  })
  pump()
  return Promise.all(batch)
}

export const retryFailedDownloads = async() => enqueueOfflineBatch(queue.failed)

export const retryFailedOffline = () => {
  void retryFailedDownloads()
}

export const cancelPendingDownloads = () => {
  // Once native publishing starts, finish indexing the file it creates.
  for (const job of [...pending.splice(0), ...active]) {
    if (job.publishing) continue
    active.delete(job)
    jobs.delete(job.song.id)
    if (job.downloadId != null) stopDownload(job.downloadId)
    job.resolve('skipped')
  }
  failed.clear()
  pump()
}

export const clearFailedOffline = () => {
  failed.clear()
  pump()
}

export const downloadSong = (song: LX.Music.MusicInfo) => {
  if (song.source == 'local' || jobs.has(song.id)) return
  if (!hasDownload(song.id)) toast(`${global.i18n.t('music_saving')} · ${song.name}`)
  void enqueueOfflineBatch([song]).then(([result]) => {
    if (result == 'failed') {
      if (queue.failedReasons[song.id] != 'wifi') toast(`${song.name} · ${global.i18n.t('music_save_failed')}`, 'long')
    } else if (result == 'success' || hasDownload(song.id)) {
      const publicMusic = Platform.OS == 'android' && Number(Platform.Version) >= 29
      toast(global.i18n.t(publicMusic ? 'music_save_location' : 'music_saved'))
    }
  })
}

export const downloadSongs = async(songs: LX.Music.MusicInfo[]) => {
  const canMatch = usesIkun() && PLAYBACK_SOURCE_ORDER.some(assertApiSupport)
  const online = songs.filter((song): song is Song => song.source != 'local' && (canMatch || assertApiSupport(song.source)))
  const counts = { success: 0, skipped: songs.length - online.length, failed: 0 }
  const results = await enqueueOfflineBatch(online)
  for (const result of results) counts[result]++
  return counts
}
