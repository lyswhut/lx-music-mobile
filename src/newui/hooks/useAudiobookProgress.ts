import { useCallback, useEffect, useSyncExternalStore } from 'react'

import {
  getAudiobookProgress,
  startAudiobookProgressRecorder,
  subscribeAudiobookProgress,
  type TyAlbumProgress,
} from '@/core/audiobook'

/**
 * 读某专辑的收听进度（见 core/audiobook/progress）：
 * 订阅即触发一次读盘，读回 / 写入都会让详情页的「继续收听」与入场定位刷新。
 */
export const useAudiobookProgress = (albumId: number | string): TyAlbumProgress | null => {
  const getSnapshot = useCallback(() => getAudiobookProgress(albumId), [albumId])
  return useSyncExternalStore(subscribeAudiobookProgress, getSnapshot)
}

/** 挂载「切歌即记章节」的订阅（幂等）。主屏容器挂载时调一次即可 */
export const useAudiobookProgressRecorder = () => {
  useEffect(() => {
    startAudiobookProgressRecorder()
  }, [])
}
