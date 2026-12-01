import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'

import { getListDetail } from '@/core/songlist'
import {
  NEW_UI_BOARD_LIST_ID_PREFIX,
  NEW_UI_PLD_LOAD_TIMEOUT_MS,
  NEW_UI_PLAYLIST_COVER,
} from '@/newui/const'
import { withTimeout } from '@/newui/utils/promise'

import { hasPlatformHome, type MyPlaylistItem } from './useMyPlaylists'

/*
 * 「我的歌单」里平台收藏单的真封面：本地歌单条目没有封面字段，只能按 source + sourceListId
 * 现查 core/songlist.getListDetail 的 info.img。
 * 只缓存成功，失败按 retryMs 退避可重问；最多 3 份并发，同 key 只发一次；成功后通知所有实例重读。
 * 「存整榜」进来的坐标（board__ 前缀）榜单侧本就没有封面，继续走程序化封面。
 */

/** 一次取图任务（key 用平台坐标，与缓存/去重同一口径） */
interface CoverTask {
  key: string
  /** 卡片侧的记账 id（= 本地歌单 id，消费方按它取图） */
  listId: string
  source: LX.OnlineSource
  sourceListId: string
}

/** 封面地址落盘 key：冷启动先按存档铺图，不必等平台回包 */
const COVER_STORAGE_KEY = 'newui.playlistCovers'
/** 存档有效期：平台换封面不频繁，过期后再重查 */
const COVER_TTL_MS = 7 * 24 * 60 * 60 * 1000
/** 存档条数上限：超出按写入时间淘汰最旧的 */
const COVER_STORE_LIMIT = 300
/** 写盘防抖：一次启动会连着取多份封面，合并成一次写入 */
const COVER_SAVE_DEBOUNCE_MS = 400

/** 存档条目（只存成功取到的封面） */
interface StoredCover {
  img: string
  ts: number
}

/** 成功拿到的封面（key → 图片地址 + 写入时间）；失败不写这里 */
const coverCache = new Map<string, StoredCover>()
/** 在途 / 已入队的坐标，同坐标并发只发一次 */
const inFlight = new Set<string>()
/** 每个坐标上一次发起的时间戳，用作失败退避窗口 */
const lastAttemptAt = new Map<string, number>()
/** 在挂的实例：任何一份图落地，通知它们各自重读缓存 */
const listeners = new Set<() => void>()
const queue: CoverTask[] = []
/** 当前占用的并发位（超时放行时释放，慢请求之后仍可补进缓存） */
let running = 0
/** 读档是否完成；完成前不做「存档已有就不问平台」的判定 */
let hydrated = false
let hydrating: Promise<void> | null = null
let saveTimer: ReturnType<typeof setTimeout> | null = null

const notifyListeners = () => {
  for (const listener of [...listeners]) listener()
}

const isFresh = (ts: number): boolean => Date.now() - ts <= COVER_TTL_MS

/** 存档解析：形状不完整、空地址、已过期的一律丢弃 */
const parseStoredCovers = (raw: string): Map<string, StoredCover> => {
  const out = new Map<string, StoredCover>()
  try {
    const parsed: unknown = JSON.parse(raw)
    if (parsed == null || typeof parsed !== 'object') return out
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (value == null || typeof value !== 'object') continue
      const { img, ts } = value as { img?: unknown, ts?: unknown }
      if (typeof img !== 'string' || img.length === 0) continue
      if (typeof ts !== 'number' || !isFresh(ts)) continue
      out.set(key, { img, ts })
    }
  } catch {
    // 存档损坏按无存档处理
  }
  return out
}

/** 写盘（防抖 + 按时间淘汰超出上限的旧条目；内存表不裁，避免屏上已铺的图被抽走） */
const scheduleSave = () => {
  if (saveTimer) clearTimeout(saveTimer)
  saveTimer = setTimeout(() => {
    saveTimer = null
    const data: Record<string, StoredCover> = {}
    for (const [key, entry] of [...coverCache.entries()]
      .sort((a, b) => b[1].ts - a[1].ts)
      .slice(0, COVER_STORE_LIMIT)) {
      data[key] = entry
    }
    void AsyncStorage.setItem(COVER_STORAGE_KEY, JSON.stringify(data)).catch(() => {
      // 写失败不影响本次会话：内存里仍有图，下次启动最多少几份存档
    })
  }, COVER_SAVE_DEBOUNCE_MS)
}

/** 冷启动读一次存档（并发调用共享同一 Promise）；读到的图直接进内存缓存并通知在挂实例 */
const ensureHydrated = async(): Promise<void> => {
  if (hydrated) return
  if (hydrating == null) {
    hydrating = AsyncStorage.getItem(COVER_STORAGE_KEY)
      .then(raw => {
        if (raw != null) {
          for (const [key, entry] of parseStoredCovers(raw)) {
            // 读盘期间已经问回新图的，不覆盖
            if (!coverCache.has(key)) coverCache.set(key, entry)
          }
        }
      })
      .catch(() => {
        // 读失败视为无存档：照常向平台查询
      })
      .finally(() => {
        hydrated = true
        hydrating = null
        // 读档完成后通知一次：已挂载的卡片按存档立刻铺图
        notifyListeners()
      })
  }
  if (hydrating != null) await hydrating
}

// 模块加载即读档：我的页首帧尽量直接按存档铺图，不等平台回包
void ensureHydrated()

/** 该条目要不要问平台：有平台坐标，且不是「存整榜」的榜单坐标 */
const coverTaskOf = (list: MyPlaylistItem): CoverTask | null => {
  // 与卡面分叉共用 hasPlatformHome，不两处各写一遍
  if (!hasPlatformHome(list)) return null
  const sourceListId = list.sourceListId as string
  if (sourceListId.startsWith(NEW_UI_BOARD_LIST_ID_PREFIX)) return null
  return {
    key: `${list.source}__${sourceListId}`,
    listId: list.id,
    source: list.source as LX.OnlineSource,
    sourceListId,
  }
}

const readCovers = (lists: MyPlaylistItem[]): Record<string, string> => {
  const next: Record<string, string> = {}
  for (const list of lists) {
    const task = coverTaskOf(list)
    if (task == null) continue
    const entry = coverCache.get(task.key)
    if (entry != null && isFresh(entry.ts)) next[list.id] = entry.img
  }
  return next
}

const isSameCovers = (a: Record<string, string>, b: Record<string, string>): boolean => {
  const aKeys = Object.keys(a)
  if (aKeys.length !== Object.keys(b).length) return false
  return aKeys.every(key => a[key] === b[key])
}

const pump = () => {
  while (running < NEW_UI_PLAYLIST_COVER.concurrency && queue.length > 0) {
    const task = queue.shift() as CoverTask
    running++
    inFlight.add(task.key)
    lastAttemptAt.set(task.key, Date.now())

    const detail = getListDetail(task.sourceListId, task.source, 1)
    // 拿到图就入缓存并通知（即使慢于超时或来自旧挂载）
    void detail.then(
      result => {
        inFlight.delete(task.key)
        const img = result.info.img
        if (img != null && img.length > 0) {
          coverCache.set(task.key, { img, ts: Date.now() })
          scheduleSave()
          notifyListeners()
        }
      },
      () => {
        // 失败只清在途标记，退避窗口过后允许再问
        inFlight.delete(task.key)
      },
    )
    // 超时只放行并发位，不取消请求本身
    void withTimeout(detail, NEW_UI_PLD_LOAD_TIMEOUT_MS).then(
      () => {
        running--
        pump()
      },
      () => {
        running--
        pump()
      },
    )
  }
}

const enqueue = (lists: MyPlaylistItem[]) => {
  // 先等读档完成：存档里已有的坐标不再问平台，避免冷启动重复请求、卡片二次换图
  void ensureHydrated().then(() => {
    const now = Date.now()
    for (const list of lists) {
      const task = coverTaskOf(list)
      if (task == null || inFlight.has(task.key)) continue
      const cached = coverCache.get(task.key)
      if (cached != null) {
        if (isFresh(cached.ts)) continue
        // 过期：清掉重新问
        coverCache.delete(task.key)
      }
      const last = lastAttemptAt.get(task.key)
      if (last != null && now - last < NEW_UI_PLAYLIST_COVER.retryMs) continue
      if (queue.some(item => item.key === task.key)) continue
      queue.push(task)
    }
    pump()
  })
}

/** 「我的歌单」卡片的平台真封面：返回 `本地歌单 id → 封面地址`，取不到则无该项，由 Art 退回内置版式 */
export const useMyPlaylistCovers = (lists: MyPlaylistItem[]): Record<string, string> => {
  const [covers, setCovers] = useState<Record<string, string>>(() => readCovers(lists))

  useEffect(() => {
    const sync = () => {
      const next = readCovers(lists)
      setCovers(prev => (isSameCovers(prev, next) ? prev : next))
    }
    listeners.add(sync)
    sync()
    enqueue(lists)
    return () => {
      listeners.delete(sync)
    }
  }, [lists])

  return covers
}
