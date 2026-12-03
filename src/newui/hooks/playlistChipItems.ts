import { useEffect, useMemo } from 'react'

import type { ChipRowItem } from '@/newui/components'

import {
  clampPlaylistTagRecents,
  PLAYLIST_TAG_RECENTS_LIMIT,
  PLAYLIST_TAG_RECENTS_LIMIT_PHONE,
  usePlaylistTagRecents,
} from './playlistTagRecents'
import { NEW_UI_PLAYLIST_REC_TAG } from './usePlaylistCategories'
import { useWideLayout } from './useWideLayout'
import type { PlaylistTagSelection } from './playlistTagSelection'

/**
 * 歌单页分类 chip 行装配：首位「推荐」+ 本地 FIFO 缓存（横屏 / 宽屏最多 5 枚、竖屏 3 枚，
 * 按平台分桶），去重保证 key 唯一；选中项在缓存读盘完成前也兜底显示。
 */
export const usePlaylistChipItems = (
  items: ChipRowItem[],
  selection: PlaylistTagSelection,
): ChipRowItem[] => {
  const recents = usePlaylistTagRecents()
  // 横竖屏判据复用全应用唯一入口 useWideLayout：phone 档 = 手机竖屏，其余（横屏/车机/PAD）为宽屏档
  const { variant } = useWideLayout()
  // 档位切换即按当前容量收缩自选缓存：横屏 5 枚转竖屏按 FIFO 收掉最旧两枚，回转屏不补回；
  // 依赖带上 recents 引用——竖屏下新选第 4 枚时缓存会暂时超容，收缩后再收敛（clamp 幂等，收敛后不再触发）
  useEffect(() => {
    clampPlaylistTagRecents(variant === 'phone' ? PLAYLIST_TAG_RECENTS_LIMIT_PHONE : PLAYLIST_TAG_RECENTS_LIMIT)
  }, [variant, recents])
  return useMemo(() => {
    if (items.length === 0) return items
    const candidates: ChipRowItem[] = [items[0], ...recents]
    if (
      selection.key !== NEW_UI_PLAYLIST_REC_TAG &&
      !candidates.some(item => String(item.key) === String(selection.key))
    ) {
      candidates.push({ key: String(selection.key), label: selection.label })
    }
    const seen = new Set<string>()
    const out: ChipRowItem[] = []
    for (const item of [...candidates, ...items.slice(1)]) {
      if (seen.has(item.key)) continue
      seen.add(item.key)
      out.push(item)
    }
    return out
  }, [items, recents, selection])
}
