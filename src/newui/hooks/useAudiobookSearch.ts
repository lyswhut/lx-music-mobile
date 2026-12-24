import { useCallback, useRef, useState } from 'react'

import { fetchSearchAlbums, type TySearchAlbum, type TySearchPage } from '@/core/audiobook'
import { NEW_UI_AUDIOBOOK_EMPTY } from '@/newui/const'

export interface AudiobookSearchState {
  /** 已累加取回的专辑（跨页按 id 去重） */
  items: TySearchAlbum[]
  /** 首批在途 */
  loading: boolean
  /** 首批失败文案；null 正常 */
  error: string | null
  /** 站点报的结果总数（尾注「已列出 N / M」） */
  total: number
  /** 站点还报了下一页 */
  hasMore: boolean
  /** 追加批在途 */
  batchLoading: boolean
  /** 上一批失败（触底不自动重试，状态行点击重打同一页） */
  batchFailed: boolean
  /** 换词 / 清空：作废在途请求并清空累加态 */
  reset: () => void
  /** 落第 1 页（搜索层三路并发成功后调用） */
  setFirstPage: (keyword: string, result: TySearchPage) => void
  /** 第 1 页失败（搜索层三路并发失败后调用） */
  setFirstError: (keyword: string) => void
  /** 触底续取下一页 */
  loadNextBatch: () => void
  /** 状态行点击：失败则重打同一页，否则续取下一批 */
  loadMore: () => void
}

/**
 * 搜索层「听书」结果的分页续取：首屏由搜索层三路并发统一取回后经 setFirstPage 落盘，
 * 后续页由本 hook 按游标续取（每页 10 条，has_more 判尾）。
 *
 * 与 useAudiobookAlbums 同套防竞态口径（reqSeq 代次令牌 + keyword 校验 + pageRef 游标 + busyRef 闸门）：
 * 换词 / 清空后的迟到旧页整份作废；失败不推进游标，重试仍打同一页。
 */
export const useAudiobookSearch = (): AudiobookSearchState => {
  const [items, setItems] = useState<TySearchAlbum[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [total, setTotal] = useState(0)
  const [hasMore, setHasMore] = useState(false)
  const [batchLoading, setBatchLoading] = useState(false)
  const [batchFailed, setBatchFailed] = useState(false)

  const reqSeqRef = useRef(0)
  const keywordRef = useRef('')
  // 最后成功取回的页码（0 = 首批未落）；失败不推进
  const pageRef = useRef(0)
  const idsRef = useRef<Set<number>>(new Set())
  const itemsRef = useRef<TySearchAlbum[]>([])
  const busyRef = useRef(false)
  const doneRef = useRef(false)
  const failedRef = useRef(false)

  const fetchPage = useCallback((page: number, keyword: string) => {
    const seq = ++reqSeqRef.current
    busyRef.current = true
    setBatchLoading(true)
    setBatchFailed(false)
    failedRef.current = false
    void fetchSearchAlbums(keyword, page)
      .then(result => {
        if (seq !== reqSeqRef.current || keyword !== keywordRef.current) return
        busyRef.current = false
        setBatchLoading(false)
        pageRef.current = page
        const fresh = result.items.filter(item => !idsRef.current.has(item.id))
        for (const item of fresh) idsRef.current.add(item.id)
        itemsRef.current = [...itemsRef.current, ...fresh]
        setItems(itemsRef.current)
        setHasMore(result.hasMore)
        if (!result.hasMore) doneRef.current = true
      })
      .catch(() => {
        if (seq !== reqSeqRef.current || keyword !== keywordRef.current) return
        busyRef.current = false
        setBatchLoading(false)
        failedRef.current = true
        setBatchFailed(true)
      })
  }, [])

  const reset = useCallback(() => {
    reqSeqRef.current += 1
    keywordRef.current = ''
    busyRef.current = false
    pageRef.current = 0
    idsRef.current = new Set()
    itemsRef.current = []
    doneRef.current = false
    failedRef.current = false
    setItems([])
    setLoading(false)
    setError(null)
    setTotal(0)
    setHasMore(false)
    setBatchLoading(false)
    setBatchFailed(false)
  }, [])

  const setFirstPage = useCallback((keyword: string, result: TySearchPage) => {
    // 作废上一次搜索可能还在途的追加页
    reqSeqRef.current += 1
    keywordRef.current = keyword
    busyRef.current = false
    pageRef.current = 1
    idsRef.current = new Set(result.items.map(item => item.id))
    itemsRef.current = [...result.items]
    doneRef.current = !result.hasMore
    failedRef.current = false
    setItems(itemsRef.current)
    setLoading(false)
    setError(null)
    setTotal(result.total)
    setHasMore(result.hasMore)
    setBatchLoading(false)
    setBatchFailed(false)
  }, [])

  const setFirstError = useCallback((keyword: string) => {
    reqSeqRef.current += 1
    keywordRef.current = keyword
    busyRef.current = false
    pageRef.current = 0
    idsRef.current = new Set()
    itemsRef.current = []
    doneRef.current = false
    failedRef.current = false
    setItems([])
    setLoading(false)
    setError(NEW_UI_AUDIOBOOK_EMPTY.failed)
    setTotal(0)
    setHasMore(false)
    setBatchLoading(false)
    setBatchFailed(false)
  }, [])

  // 触底续取：在途 / 取完 / 上一批失败都不发（失败留给状态行点击重试）
  const loadNextBatch = useCallback(() => {
    const keyword = keywordRef.current
    if (busyRef.current || doneRef.current || failedRef.current) return
    if (pageRef.current === 0 || !keyword) return
    fetchPage(pageRef.current + 1, keyword)
  }, [fetchPage])

  // 状态行点击：失败则 pageRef 未推进，重打同一页；否则续取下一批
  const loadMore = useCallback(() => {
    const keyword = keywordRef.current
    if (busyRef.current || doneRef.current) return
    if (pageRef.current === 0 || !keyword) return
    fetchPage(pageRef.current + 1, keyword)
  }, [fetchPage])

  return {
    items,
    loading,
    error,
    total,
    hasMore,
    batchLoading,
    batchFailed,
    reset,
    setFirstPage,
    setFirstError,
    loadNextBatch,
    loadMore,
  }
}
