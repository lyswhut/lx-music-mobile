import { useCallback, useEffect, useRef } from 'react'
import { search } from '@/core/search/songlist'
import Songlist, { type SonglistType } from '@/screens/Home/Views/SongList/components/Songlist'
import playlists, { type Source } from '@/store/search/songlist/state'

export default ({ query, source, top }: { query: string, source: Source, top: number }) => {
  const list = useRef<SonglistType>(null)
  const request = useRef(0)
  const info = playlists.listInfos[source]!
  const next = useRef(1)
  const load = useCallback((page: number, refresh = false) => {
    const token = ++request.current
    list.current?.setStatus(refresh ? 'refreshing' : 'loading')
    void search(query, page, source).then(items => {
      if (token != request.current) return
      list.current?.setList(items, source == 'all')
      next.current = page + 1
      const more = source == 'all' ? Object.values(playlists.maxPages).some(limit => limit > page) : info.total > info.limit * page
      list.current?.setStatus(more ? 'idle' : 'end')
    }, () => {
      if (token == request.current) list.current?.setStatus('error')
    })
  }, [query, source, info])

  useEffect(() => {
    load(1)
    return () => { request.current++ }
  }, [load])

  return (
    <Songlist ref={list} top={top} onRefresh={() => { load(1, true) }}
      onLoadMore={() => { load(next.current) }} />
  )
}
