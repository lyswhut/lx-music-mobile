/**
 * 听书收听进度：albumId → { chapterIdx(1-based), timeSec, updatedAt }，落盘持久化。
 * 模式与 shelf.ts 同款（内存快照 + listeners + notify，惰性 load），key 见
 * config/constant storageDataPrefix.audiobookProgress，整张表一次存。
 * 记录点三处：
 * - 详情页 playAt 起播写坐标（续播时带秒位）；
 * - 全局切歌跟随 startAudiobookProgressRecorder（主播放器自动连播也记得住）；
 * - 详情页退场（componentDidDisappear / unmount）写真实秒位。
 */
import { getData, saveData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'
import { AUDIOBOOK_SOURCE, songToChapterRef } from './api'

export interface TyAlbumProgress {
  /** 1-based，与章节曲目 id / play 接口 chapter_idx 同口径 */
  chapterIdx: number
  /** 章节内秒位 */
  timeSec: number
  updatedAt: number
}

type Listener = () => void
const listeners = new Set<Listener>()

let records: Record<string, TyAlbumProgress> = {}
let loaded = false
let loading = false
let started = false

const notify = () => {
  for (const listener of listeners) listener()
}

/** 读回校验：只留形状完整的条目（旧存档/异常数据直接丢弃） */
const sanitizeStored = (raw: unknown): Record<string, TyAlbumProgress> | null => {
  if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return null
  const out: Record<string, TyAlbumProgress> = {}
  for (const [key, value] of Object.entries(raw as Record<string, unknown>)) {
    const r = value as Partial<TyAlbumProgress> | null
    if (r == null || typeof r !== 'object') continue
    if (typeof r.chapterIdx !== 'number' || typeof r.timeSec !== 'number') continue
    if (!Number.isFinite(r.chapterIdx) || r.chapterIdx < 1) continue
    out[key] = {
      chapterIdx: r.chapterIdx,
      timeSec: Math.max(0, r.timeSec),
      updatedAt: typeof r.updatedAt === 'number' ? r.updatedAt : 0,
    }
  }
  return out
}

/** 只从存储读一次（幂等）；读回期间已记的新进度优先 */
const load = () => {
  if (loaded || loading) return
  loading = true
  void getData<unknown>(storageDataPrefix.audiobookProgress)
    .then(raw => {
      const stored = sanitizeStored(raw)
      if (stored == null) return
      // 同专辑以内存（更新）为准，其余条目并进来
      records = { ...stored, ...records }
    })
    .catch(() => {
      // 存储读失败视为无记录
    })
    .finally(() => {
      loaded = true
      loading = false
      notify()
    })
}

/** 落盘节流窗口：切歌 / 退场可能连写，1s 聚合成一次整表写 */
const SAVE_THROTTLE_MS = 1000
let saveTimer: ReturnType<typeof setTimeout> | null = null
let lastSaveAt = 0

const flushToStorage = () => {
  lastSaveAt = Date.now()
  void saveData(storageDataPrefix.audiobookProgress, records).catch(() => {
    // 落盘失败不打断播放：进度在本机内存里仍有效
  })
}
const persist = () => {
  const wait = SAVE_THROTTLE_MS - (Date.now() - lastSaveAt)
  if (wait <= 0) {
    flushToStorage()
    return
  }
  // 窗口内的后续写入不再排新表：尾部那一次整表落盘自然带上最新值
  if (saveTimer) return
  saveTimer = setTimeout(() => {
    saveTimer = null
    flushToStorage()
  }, wait)
}

/** 读某专辑的收听记录（同步快照；无记录 null） */
export const getAudiobookProgress = (albumId: number | string): TyAlbumProgress | null =>
  records[String(albumId)] ?? null

/** 写一条进度：内存与订阅者即时更新，落盘 1s 节流 */
export const saveAudiobookProgress = (albumId: number | string, chapterIdx: number, timeSec: number) => {
  records = { ...records, [String(albumId)]: { chapterIdx, timeSec, updatedAt: Date.now() } }
  persist()
  notify()
}

/** 订阅进度变化（订阅即触发一次读盘） */
export const subscribeAudiobookProgress = (listener: Listener): (() => void) => {
  listeners.add(listener)
  load()
  return () => {
    listeners.delete(listener)
  }
}

/** 听书伪音源曲目判定（source 在构造边界处断言过，读取一律按字符串比） */
const toChapterRef = (musicInfo: LX.Player.PlayMusic | null) =>
  musicInfo != null && 'source' in musicInfo && (musicInfo.source as string) === AUDIOBOOK_SOURCE
    ? songToChapterRef(musicInfo)
    : null

/**
 * 全局切歌跟随（幂等启动，主屏挂载时调一次）：
 * 任何入口（主播放器自动连播 / 队列点歌）切到听书章节都落一条 chapterIdx + timeSec=0；
 * 此处不记秒位——事件触发时 playerState.progress 还是上一曲的进度，
 * 真实秒位由详情页退场写入，起播秒位由 playAt 覆盖写入。
 */
export const startAudiobookProgressRecorder = () => {
  if (started) return
  started = true
  load()
  global.state_event.on('playMusicInfoChanged', playMusicInfo => {
    const ref = toChapterRef(playMusicInfo.musicInfo)
    if (ref == null) return
    saveAudiobookProgress(ref.albumId, ref.chapterIdx, 0)
  })
}
