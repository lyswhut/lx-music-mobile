import { useSyncExternalStore } from 'react'

import { getShelfSnapshot, subscribeShelf, type TyShelfAlbum } from '@/core/audiobook'

/**
 * 「我的听书」书架读取 hook：订阅收藏变化（订阅即触发一次读盘）。
 * 写入口在 core/audiobook/shelf 的 toggleFavorite，本 hook 只读。
 */
export const useAudiobookShelf = (): TyShelfAlbum[] =>
  useSyncExternalStore(subscribeShelf, getShelfSnapshot)
