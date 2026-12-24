/**
 * 封面取图：有真图就铺真图，没有则回落种子纹理。
 * 只为当前挂载的行按需取图，按曲目 id 缓存；查不到记为「没有」，不重试、不触发全局换源。
 * 「id → 封面地址」同时落盘（AsyncStorage）：冷启动先按存档出图，不再每次都向平台重问。
 */
import AsyncStorage from '@react-native-async-storage/async-storage'

import { getPicUrl } from '@/core/music/online'

/** 落盘 key */
const STORAGE_KEY = 'newui.songPicUrls'
/** 存档有效期：过期后重新向平台问一次，避免失效地址一直铺不出来 */
const PIC_TTL_MS = 7 * 24 * 60 * 60 * 1000
/** 存档条数上限：超出按写入时间淘汰最旧的 */
const PIC_STORE_LIMIT = 1000
/** 写盘防抖：连续解析多首时合并成一次写入 */
const SAVE_DEBOUNCE_MS = 400

/** 存档条目（只存成功地址，失败结果留内存） */
interface StoredPic {
  url: string
  ts: number
}

/** id → 封面地址（null = 查过且确认没有，本次会话不再重复查） */
const cache = new Map<string, string | null>()
/** 进行中的请求（同 id 并发只发一次） */
const pending = new Map<string, Promise<string | null>>()
/** 待落盘的条目（带写入时间，供过期判定与容量淘汰） */
const persisted = new Map<string, StoredPic>()

let hydrated = false
let hydrating: Promise<void> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

const isFresh = (ts: number): boolean => Date.now() - ts <= PIC_TTL_MS

/** 存档解析：形状不完整、空地址、已过期的一律丢弃 */
const parseStored = (raw: string): Map<string, StoredPic> => {
  const out = new Map<string, StoredPic>()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed == null || typeof parsed !== 'object') return out
    for (const [id, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value == null || typeof value !== 'object') continue
      const { url, ts } = value as { url?: unknown, ts?: unknown }
      if (typeof url !== 'string' || url.length === 0) continue
      if (typeof ts !== 'number' || !isFresh(ts)) continue
      out.set(id, { url, ts })
    }
  } catch {
    // 存档损坏按无存档处理
  }
  return out
}

/** 写盘（防抖 + 按时间淘汰超出上限的旧条目，同时收紧内存表） */
const scheduleSave = () => {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    const kept = [...persisted.entries()]
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, PIC_STORE_LIMIT)
    persisted.clear()
    const data: Record<string, StoredPic> = {}
    for (const [id, entry] of kept) {
      persisted.set(id, entry)
      data[id] = entry
    }
    void AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {
      // 写失败不影响本次会话：内存缓存仍有效，下次启动最多少几张存档
    })
  }, SAVE_DEBOUNCE_MS)
}

/** 冷启动读一次存档（并发调用共享同一 Promise），读到的地址直接进内存缓存 */
const ensureHydrated = async(): Promise<void> => {
  if (hydrated) return
  if (hydrating == null) {
    hydrating = AsyncStorage.getItem(STORAGE_KEY)
      .then(raw => {
        if (raw == null) return
        for (const [id, entry] of parseStored(raw)) {
          // 读盘之前已解析出地址的不覆盖；读盘之前请求失败（null）的，以存档为准
          if (typeof cache.get(id) === 'string') continue
          cache.set(id, entry.url)
          persisted.set(id, entry)
        }
      })
      .catch(() => {
        // 读失败视为无存档：照常按需向平台查询
      })
      .finally(() => {
        hydrated = true
        hydrating = null
      })
  }
  if (hydrating != null) await hydrating
}

// 模块加载即读档：列表首帧尽量直接从存档出图，不等网络
void ensureHydrated()

/** 已查过的直接给结果；没查过返回 undefined（读档未完成时拿不到，走 resolveSongPic 兜底） */
export const getCachedSongPic = (musicInfo: LX.Music.MusicInfo | null | undefined): string | null | undefined => {
  if (musicInfo == null || musicInfo.source === 'local') return undefined
  return cache.get(musicInfo.id)
}

/** 查一首曲目的封面；失败与无图都归 null（缓存后不再重试） */
export const resolveSongPic = async(musicInfo: LX.Music.MusicInfo): Promise<string | null> => {
  if (musicInfo.source === 'local') return null
  await ensureHydrated()
  const hit = cache.get(musicInfo.id)
  if (hit !== undefined) return hit
  const inflight = pending.get(musicInfo.id)
  if (inflight) return inflight
  const task = getPicUrl({
    musicInfo,
    isRefresh: false,
    allowToggleSource: false,
  })
    .then(url => {
      const value = typeof url === 'string' && url.length > 0 ? url : null
      cache.set(musicInfo.id, value)
      if (value != null) {
        // 只落盘成功地址：失败可能是瞬时网络问题，存档留空会把它锁一周
        persisted.set(musicInfo.id, { url: value, ts: Date.now() })
        scheduleSave()
      }
      return value
    })
    .catch(() => {
      cache.set(musicInfo.id, null)
      return null
    })
    .finally(() => {
      pending.delete(musicInfo.id)
    })
  pending.set(musicInfo.id, task)
  return task
}
