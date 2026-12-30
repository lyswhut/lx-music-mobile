import { useEffect, useState, useSyncExternalStore } from 'react'
import { Platform } from 'react-native'
import AsyncStorage from '@/plugins/accountStorage'
import BackgroundTimer from 'react-native-background-timer'
import { LIST_IDS } from '@/config/constant'
import lists from '@/store/list/state'
import player from '@/store/player/state'
import { dateFormat } from '@/utils/common'
import { localMusicTags } from '@/utils/nativeModules/utils'
import { toast } from '@/utils/tools'

export interface Totals {
  count: number
  ms: number
  hours?: number[] // Listening ms in local time, starting at 06:00, 12:00, 18:00 and 00:00.
}

export interface ListeningRecord extends Totals {
  song: LX.Music.MusicInfo
  daily?: Record<string, Totals>
  firstAt?: number
  lastAt: number
  completed: number
  skipped: number
  byList: Array<Totals & { id: string, name?: string }>
}

type DatedRecord = ListeningRecord & { firstAt: number }
const prefix = 'listening.track.'
const records = new Map<string, DatedRecord>()
let snapshot: DatedRecord[] = []
const listeners = new Set<() => void>()
const publish = () => {
  snapshot = Array.from(records.values())
  listeners.forEach(notify => { notify() })
}
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const getListening = () => snapshot
export const useListening = () => useSyncExternalStore(subscribe, getListening)
export const getListeningRecord = (songId: string) => records.get(songId)

const getOrigin = () => {
  const { listId } = player.playMusicInfo
  if (listId == LIST_IDS.TEMP) {
    const { id, name } = lists.tempListMeta
    if (id.startsWith('daily__')) return { id: 'daily' }
    return { id: id || LIST_IDS.TEMP, name }
  }
  if (!listId) return { id: 'queue' }
  return { id: listId, name: lists.userList.find(item => item.id == listId)?.name }
}

const dayTotals = (daily: Record<string, Totals>, time: Date) => {
  const key = dateFormat(time, 'Y-M-D')
  if (!daily[key]) {
    const oldest = dateFormat(new Date(time.getFullYear(), time.getMonth(), time.getDate() - 399), 'Y-M-D')
    for (const day of Object.keys(daily)) {
      if (day < oldest) delete daily[day]
    }
    daily[key] = { count: 0, ms: 0 }
  }
  return daily[key]
}

const start = (song: LX.Music.MusicInfo) => {
  const previous = records.get(song.id)
  const origin = getOrigin()
  const byList = previous?.byList.slice() ?? []
  const index = byList.findIndex(item => item.id == origin.id)
  const list = { ...origin, count: (byList[index]?.count ?? 0) + 1, ms: byList[index]?.ms ?? 0 }
  if (index == -1) byList.push(list)
  else byList[index] = list
  const track = { ...song }
  track.meta = { ...previous?.song.meta, ...song.meta }
  const lastAt = Date.now()
  const daily = previous?.daily ?? {}
  dayTotals(daily, new Date(lastAt)).count++
  const record = {
    song: track,
    byList,
    daily,
    hours: previous?.hours?.slice() ?? [0, 0, 0, 0],
    ms: previous?.ms ?? 0,
    count: (previous?.count ?? 0) + 1,
    completed: previous?.completed ?? 0,
    skipped: previous?.skipped ?? 0,
    firstAt: previous?.firstAt ?? lastAt,
    lastAt,
  } satisfies ListeningRecord
  records.set(song.id, record)
  if (!previous && song.source == 'local' && Platform.OS == 'android' && (!song.meta.composer || !song.meta.genre)) {
    void localMusicTags(song.meta.filePath).then(({ composer, genre }) => {
      if (records.get(song.id) != record || (!composer && !genre)) return
      if (composer?.trim()) track.meta.composer ??= composer.trim()
      if (genre?.trim()) track.meta.genre ??= genre.trim()
      save(record)
      publish()
    }, error => {
      // Untagged or unsupported files still contribute through playback and lyric credits.
      console.warn('Local audio tags unavailable', error)
      if (session?.record == record) readCredits()
    })
  }
  return { record, list, elapsed: 0, duration: player.progress.maxPlayTime * 1000, failed: false }
}

let session: ReturnType<typeof start> | undefined
let since: number | undefined
let checkpoint: number
const historyError = () => { toast(global.i18n.t('stats_error')) }

// Use a monotonic clock only while TrackPlayer is playing. A seek is not listening time.
const tick = () => {
  if (!session || since == null) return
  const now = performance.now()
  const ms = Math.round(now - since)
  since = now
  session.elapsed += ms
  session.record.ms += ms
  session.list.ms += ms
  // Split a checkpoint that spans a local six-hour boundary.
  const end = Date.now()
  let cursor = end - ms
  while (cursor < end) {
    const time = new Date(cursor)
    const day = dayTotals(session.record.daily, time)
    const block = Math.floor(time.getHours() / 6)
    const index = block == 0 ? 3 : block - 1
    const next = Math.min(end, time.setHours((block + 1) * 6, 0, 0, 0))
    day.ms += next - cursor
    day.hours ??= [0, 0, 0, 0]
    day.hours[index] += next - cursor
    session.record.hours[index] += next - cursor
    cursor = next
  }
}

const save = (record: ListeningRecord) => {
  void AsyncStorage.setItem(prefix + record.song.id, JSON.stringify(record)).catch(historyError)
}

const readCredits = () => {
  const song = session?.record.song
  if (!song || song.id != player.musicInfo.id || song.meta.composer) return
  const match = player.musicInfo.lrc?.match(/^(?:\[[^\]\n]+\][ \t]*)*(?:作曲|词曲|詞曲|曲|composed by|composer)[ \t]*[:：][ \t]*([^\n\r[]+)/im)
  if (match) song.meta.composer = match[1].trim()
}

const onPlay = () => {
  const current = player.playMusicInfo.musicInfo
  if (!current || since != null) return
  if (!session) session = start('progress' in current ? current.metadata.musicInfo : current)
  session.failed = false
  since = performance.now()
  readCredits()
  const { record } = session
  save(record)
  publish()
  checkpoint = BackgroundTimer.setInterval(() => {
    tick()
    save(record)
  }, 20000)
}

const stopClock = () => {
  BackgroundTimer.clearInterval(checkpoint)
  tick()
  since = undefined
}

const pause = () => {
  if (!session || since == null) return
  stopClock()
  save(session.record)
  publish()
}

const finish = (changed: boolean) => {
  if (!session) return
  stopClock()
  const { record, elapsed, duration, failed } = session
  if (duration && elapsed >= duration * 0.8) record.completed++
  else if (changed && !failed && elapsed < Math.min(15000, duration ? duration * 0.2 : 15000)) record.skipped++
  save(record)
  session = undefined
  publish()
}

// Only a mounted statistics screen needs second-by-second updates.
export const useLiveListening = (active: boolean) => {
  const data = useListening()
  const playing = since != null
  const [, refresh] = useState(0)
  useEffect(() => {
    if (!active || !playing) return
    const timer = setInterval(() => { tick(); refresh(value => value + 1) }, 1000)
    return () => { clearInterval(timer) }
  }, [active, playing])
  return data
}

const validHours = (hours: number[]) => Array.isArray(hours) && hours.length == 4 &&
  hours.every(ms => Number.isFinite(ms) && ms >= 0)

const validCount = (count: number) => Number.isInteger(count) && count >= 0
const validTotals = (value: Totals) => validCount(value.count) && Number.isFinite(value.ms) && value.ms >= 0

const sanitizeDaily = (record: ListeningRecord) => {
  const { daily } = record
  if (!daily || typeof daily != 'object' || Array.isArray(daily)) {
    delete record.daily
    return
  }
  for (const [date, day] of Object.entries(daily)) {
    if (dateFormat(new Date(date + 'T00:00:00'), 'Y-M-D') != date || !day || !validTotals(day)) {
      delete daily[date]
    } else if (day.hours !== undefined && !validHours(day.hours)) delete day.hours
  }
  if (!Object.keys(daily).length) delete record.daily
}

export const validRecord = (record: ListeningRecord, key?: string): record is DatedRecord => {
  const song = record?.song
  if (typeof song?.id != 'string' || !song.id || (key !== undefined && key != prefix + song.id) ||
    typeof song.name != 'string' || typeof song.singer != 'string' || typeof song.source != 'string' ||
    !song.meta || typeof song.meta != 'object' || Array.isArray(song.meta) ||
    [song.meta.composer, song.meta.genre, song.meta.category, song.meta.picUrl].some(value => value != null && typeof value != 'string') ||
    !validTotals(record) || !record.count || !validCount(record.completed) || !validCount(record.skipped) ||
    !Number.isFinite(record.lastAt) || record.lastAt < 0 ||
    !Array.isArray(record.byList) || !record.byList.every(list => typeof list?.id == 'string' && validTotals(list)) ||
    (record.hours !== undefined && !validHours(record.hours))) {
    console.warn('Invalid listening history', key ?? song?.id)
    return false
  }
  if (record.daily !== undefined) sanitizeDaily(record)
  if (record.firstAt == null || !Number.isFinite(record.firstAt) || record.firstAt < 0 || record.firstAt > record.lastAt) {
    const firstDay = record.daily && Object.keys(record.daily).sort()[0]
    record.firstAt = firstDay ? new Date(firstDay + 'T00:00:00').getTime() : record.lastAt
  }
  return true
}

const listeningKeys = async() => (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefix))

export const clearListening = async() => {
  const keys = await listeningKeys()
  if (session) {
    stopClock()
    session = undefined
  }
  records.clear()
  publish()
  if (keys.length) await AsyncStorage.multiRemove(keys)
}

export const exportListening = (): ListeningRecord[] => {
  tick()
  return Array.from(records.values())
}

export const importListening = async(history: ListeningRecord[]) => {
  if (!Array.isArray(history)) {
    console.warn('Invalid listening history backup')
    return
  }
  const updates = new Map<string, DatedRecord>()
  for (const record of history) {
    if (!validRecord(record)) continue
    const id = record.song.id
    const previous = updates.get(id) ?? records.get(id)
    // Backups contain cumulative totals. Re-importing a snapshot must not double them.
    if (previous && (previous == session?.record || previous.lastAt > record.lastAt ||
      (previous.lastAt == record.lastAt && previous.ms >= record.ms))) continue
    if (previous) record.firstAt = Math.min(previous.firstAt, record.firstAt)
    updates.set(id, record)
  }
  if (!updates.size) return
  await AsyncStorage.multiSet(Array.from(updates, ([id, record]) => [prefix + id, JSON.stringify(record)]))
  for (const [id, record] of updates) records.set(id, record)
  publish()
}

export const replaceOnlineListening = async(history: ListeningRecord[]) => {
  const ids = new Set(history.map(record => record.song.id))
  const removed = snapshot.filter(record => record.song.source != 'local' && record != session?.record && !ids.has(record.song.id))
  await importListening(history)
  if (!removed.length) return
  await AsyncStorage.multiRemove(removed.map(record => prefix + record.song.id))
  for (const record of removed) records.delete(record.song.id)
  publish()
}

const loadListening = async() => {
  const keys = await listeningKeys()
  for (let i = 0; i < keys.length; i += 250) {
    const batch = await AsyncStorage.multiGet(keys.slice(i, i + 250))
    for (const [key, value] of batch) {
      if (value == null) continue
      let record: ListeningRecord
      try {
        record = JSON.parse(value)
      } catch (error) {
        console.warn('Invalid listening JSON', key, error)
        continue
      }
      if (validRecord(record, key)) records.set(record.song.id, record)
    }
  }
}

const registerListeners = () => {
  // Progress is reset before musicToggled. Remember the duration as soon as it is known.
  global.state_event.on('playProgressChanged', ({ maxPlayTime }) => {
    if (session && maxPlayTime > 0) session.duration = maxPlayTime * 1000
  })
  global.app_event.on('playerPlaying', onPlay)
  global.app_event.on('lyricUpdated', readCredits)
  global.app_event.on('pause', pause)
  global.app_event.on('playerLoadstart', pause)
  global.app_event.on('playerError', () => {
    if (session) session.failed = true
    pause()
  })
  global.app_event.on('musicToggled', () => { finish(true) })
  global.app_event.on('stop', () => { finish(false) })
  global.app_event.on('playerEnded', () => { finish(false) })
}

export const initListening = async() => {
  try {
    await loadListening()
  } finally {
    registerListeners()
    publish()
  }
}
