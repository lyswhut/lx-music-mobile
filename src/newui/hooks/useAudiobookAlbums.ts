import { useCallback, useEffect, useRef, useState } from 'react'

import { fetchAlbumList, type TyAlbumListItem, type TySection } from '@/core/audiobook'
import { NEW_UI_AUDIOBOOK_EMPTY } from '@/newui/const'

export interface AudiobookAlbumsState {
  /** 已累加取回的专辑（跨页按 id 去重） */
  items: TyAlbumListItem[]
  /** 首批在途（整页空态用）；追加批期间恒 false，旧内容不被空态顶掉 */
  loading: boolean
  /** 首批失败文案；null 正常。追加批失败不写这里，见 batchFailed */
  error: string | null
  /** 站点还报了下一页 */
  hasMore: boolean
  /** 追加批请求在途 */
  batchLoading: boolean
  /** 上一批请求失败（触底不自动重试，状态行点击重打同一页） */
  batchFailed: boolean
  /** 触底续取下一页 */
  loadNextBatch: () => void
  /** 状态行点击：上一批失败则重打同一页，否则续取下一批 */
  loadMore: () => void
  /** 首批失败后的整批重试 */
  reload: () => void
}

/**
 * 听书 Tab 页专辑列表的分页续取：section 即数据档，切分区作废旧页、重打第 1 页。
 *
 * 与 usePlaylistPool 同一套防竞态口径（reqSeq 代次令牌 + pageRef 游标 + busyRef 闸门）：
 * 只有最新一代请求的 settle 允许落 state，切分区后的迟到旧页整份作废；
 * 失败不推进游标，重试仍打同一页。站点每页 30 条、has_more 报还有没有，
 * 本地不再叠显示窗口，取回即上屏（列表在 PageViewport 里跟页滚动，量级可控）。
 */
export const useAudiobookAlbums = (section: TySection): AudiobookAlbumsState => {
  const [items, setItems] = useState<TyAlbumListItem[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(true)
  const [batchLoading, setBatchLoading] = useState(false)
  const [batchFailed, setBatchFailed] = useState(false)

  const reqSeqRef = useRef(0)
  // 最后成功取回的页码（0 = 首批未落）；失败不推进
  const pageRef = useRef(0)
  const idsRef = useRef<Set<number>>(new Set())
  const itemsRef = useRef<TyAlbumListItem[]>([])
  const busyRef = useRef(false)
  const doneRef = useRef(false)
  const failedRef = useRef(false)

  const fetchPage = useCallback((page: number, append: boolean) => {
    const seq = ++reqSeqRef.current
    busyRef.current = true
    if (append) {
      setBatchLoading(true)
      setBatchFailed(false)
      failedRef.current = false
    } else {
      setLoading(true)
      setError(null)
    }
    void fetchAlbumList(section, page)
      .then(result => {
        if (seq !== reqSeqRef.current) return // 分区已切走：旧页整份作废
        busyRef.current = false
        setBatchLoading(false)
        pageRef.current = page
        const fresh = append
          ? result.items.filter(item => !idsRef.current.has(item.id))
          : result.items
        for (const item of fresh) idsRef.current.add(item.id)
        itemsRef.current = append ? [...itemsRef.current, ...fresh] : [...result.items]
        setItems(itemsRef.current)
        setHasMore(result.hasMore)
        if (!result.hasMore) doneRef.current = true
        setLoading(false)
      })
      .catch(() => {
        if (seq !== reqSeqRef.current) return
        busyRef.current = false
        setBatchLoading(false)
        if (append) {
          failedRef.current = true
          setBatchFailed(true)
        } else {
          setError(NEW_UI_AUDIOBOOK_EMPTY.failed)
          setLoading(false)
        }
      })
  }, [section])

  // 换分区 / 重进本页都回到第一批：先作废在途请求，清空累加态，再重打第 1 页
  const resetAndLoad = useCallback(() => {
    reqSeqRef.current += 1
    busyRef.current = false
    pageRef.current = 0
    idsRef.current = new Set()
    itemsRef.current = []
    doneRef.current = false
    failedRef.current = false
    setItems([])
    setError(null)
    setHasMore(true)
    setBatchLoading(false)
    setBatchFailed(false)
    setLoading(true)
    void fetchPage(1, false)
  }, [fetchPage])

  useEffect(() => {
    resetAndLoad()
  }, [resetAndLoad])

  // 触底续取：在途 / 取完 / 上一批失败都不发（失败留给状态行点击重试）
  const loadNextBatch = useCallback(() => {
    if (busyRef.current || doneRef.current || failedRef.current) return
    if (pageRef.current === 0) return
    void fetchPage(pageRef.current + 1, true)
  }, [fetchPage])

  // 状态行点击：失败则重打同一页（pageRef 只在成功时推进），否则照常续取
  const loadMore = useCallback(() => {
    if (busyRef.current || doneRef.current) return
    if (pageRef.current === 0) return
    void fetchPage(pageRef.current + 1, true)
  }, [fetchPage])

  const reload = useCallback(() => {
    void fetchPage(1, false)
  }, [fetchPage])

  return {
    items,
    loading,
    error,
    hasMore: hasMore && !doneRef.current,
    batchLoading,
    batchFailed,
    loadNextBatch,
    loadMore,
    reload,
  }
}
