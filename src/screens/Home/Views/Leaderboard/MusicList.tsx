import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef } from 'react'
import OnlineList, { type OnlineListProps, type OnlineListType } from '@/components/OnlineList'
import { getListDetail, setListDetail, setListDetailInfo } from '@/core/leaderboard'
import boardState from '@/store/leaderboard/state'
import { handlePlay } from './listAction'

export interface MusicListType {
  loadList: (source: LX.OnlineSource, listId: string) => void
}

interface Props {
  header?: OnlineListProps['ListHeaderComponent']
  onTopTrack?: (id: string, track: LX.Music.MusicInfoOnline) => void
}

export default forwardRef<MusicListType, Props>(({ header, onTopTrack }, ref) => {
  const listRef = useRef<OnlineListType>(null)
  const request = useRef(0)
  useEffect(() => () => { request.current++ }, [])

  const load = useCallback((page: number, refresh = false) => {
    const { id } = boardState.listDetailInfo
    const token = ++request.current
    listRef.current?.setStatus(refresh ? 'refreshing' : 'loading')
    void getListDetail(id, page, refresh).then(detail => {
      // Both chart tabs share the active list. A previous response cannot own it.
      if (token != request.current) return
      const result = setListDetail(detail, id, page)
      if (page == 1 && result.list.length) onTopTrack?.(id, result.list[0])
      listRef.current?.setList(result.list, page > 1)
      listRef.current?.setStatus(result.maxPage <= page ? 'end' : 'idle')
    }, () => {
      if (token == request.current) listRef.current?.setStatus('error')
    })
  }, [onTopTrack])

  useImperativeHandle(ref, () => ({
    loadList(source, id) {
      const current = boardState.listDetailInfo
      if (current.id == id && current.source == source && current.list.length) {
        onTopTrack?.(id, current.list[0])
        listRef.current?.setList(current.list)
        listRef.current?.setStatus(current.page >= current.maxPage ? 'end' : 'idle')
        return
      }
      listRef.current?.setList([])
      setListDetailInfo(id)
      load(1)
    },
  }), [load, onTopTrack])

  return <OnlineList
    ref={listRef}
    onPlayList={index => {
      const { id, list } = boardState.listDetailInfo
      void handlePlay(id, list, index)
    }}
    onRefresh={() => { load(1, true) }}
    onLoadMore={() => {
      const { list, page } = boardState.listDetailInfo
      load(list.length ? page + 1 : 1)
    }}
    checkHomePagerIdle
    variant="chart"
    ListHeaderComponent={header}
    rowType="medium"
  />
})
