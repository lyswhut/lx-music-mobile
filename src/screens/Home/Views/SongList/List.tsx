import { useCallback, useEffect, useRef } from 'react'
import { fetchUnifiedPlaylists, type PlaylistFilters, type UnifiedPage } from '@/core/unifiedSonglist'
import Songlist, { type SonglistType } from './components/Songlist'

export default ({ moodId, sort, customTag }: PlaylistFilters) => {
  const list = useRef<SonglistType>(null)
  const request = useRef<AbortController>()
  const previous = useRef<UnifiedPage>()

  const load = useCallback((refresh = false) => {
    if (request.current && !refresh) return
    request.current?.abort()
    const controller = new AbortController()
    request.current = controller
    if (refresh) previous.current = undefined
    const page = previous.current ? previous.current.page + 1 : 1
    list.current?.setStatus(refresh ? 'refreshing' : 'loading')
    void fetchUnifiedPlaylists(moodId, sort, page, customTag, {
      previous: previous.current,
      signal: controller.signal,
    }).then(result => {
      if (controller.signal.aborted) return
      request.current = undefined
      previous.current = result
      list.current?.setList(result.list)
      list.current?.setStatus(result.nextSources.length ? 'idle' : 'end')
    }, () => {
      if (controller.signal.aborted) return
      request.current = undefined
      list.current?.setStatus('error')
    })
  }, [moodId, sort, customTag])

  useEffect(() => {
    load()
    return () => {
      request.current?.abort()
      request.current = undefined
    }
  }, [load])

  return <Songlist ref={list} spotlight onRefresh={() => { load(true) }} onLoadMore={() => { load() }} />
}
