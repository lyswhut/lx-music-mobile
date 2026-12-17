import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { View } from 'react-native'
import OnlineList, { type OnlineListType } from '@/components/OnlineList'
import { type Status } from '@/components/OnlineList/List'
import { collectEntries, type Song } from '@/core/search/catalog'
import { search } from '@/core/search/music'
import { clearListInfo, search as searchPlaylists } from '@/core/search/songlist'
import music from '@/store/search/music/state'
import playlists from '@/store/search/songlist/state'
import { type SearchType } from '@/store/search/state'
import Songlist, { type SonglistType } from '../SongList/components/Songlist'
import { CatalogList, useCatalog } from './Catalog'
import UnifiedResults, { openEntry } from './UnifiedResults'

interface Props {
  editing: boolean
  query: string
  type: SearchType
  top: number
  scrollRequest: number
  library: LX.Music.MusicInfo[]
  preview: string
  onSubmit: (word: string) => void
  onType: (type: SearchType) => void
}

const songPage = async(query: string, page: number, preview?: (songs: Song[]) => void) => {
  const items = await search(query, page, 'all', preview)
  return { items, more: music.listInfos.all.maxPage > page }
}

const playlistPage = async(query: string, page: number) => {
  if (page == 1) clearListInfo('all')
  const items = await searchPlaylists(query, page, 'all')
  return { items, more: Object.values(playlists.maxPages).some(limit => limit > page) }
}

// Both stores return the cumulative list. Keep it alive while switching filters.
const useSearchPages = <T,>(query: string, started: boolean, fetchPage: (
  query: string, page: number, preview?: (items: T[]) => void
) => Promise<{ items: T[], more: boolean }>) => {
  const [items, setItems] = useState<T[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const { current: request } = useRef({ next: 1, pending: false })
  const load = useCallback((refresh = false) => {
    if (request.pending) return
    request.pending = true
    if (refresh) request.next = 1
    const page = request.next
    setStatus(refresh ? 'refreshing' : 'loading')
    void fetchPage(query, page, page == 1 && !refresh ? setItems : undefined).then(result => {
      request.pending = false
      setItems(result.items)
      request.next = page + 1
      setStatus(result.more ? 'idle' : 'end')
    }, () => {
      request.pending = false
      setStatus('error')
    })
  }, [query, fetchPage, request])
  useEffect(() => { if (started) load() }, [load, started])
  return { items, status, load }
}

export default ({ query, type, top, editing, library, preview, scrollRequest, onType, onSubmit }: Props) => {
  const list = useRef<OnlineListType>(null)
  const playlistList = useRef<SonglistType>(null)
  // A genre opens playlists directly. Typing a library match starts no online requests.
  const [started, setStarted] = useState(!!query && type != 'songlist')
  useEffect(() => { if (query && type != 'songlist') setStarted(true) }, [query, type])
  const artists = useCatalog(query, 'all', 'artist', started)
  const albums = useCatalog(query, 'all', 'album', started)
  const tracks = useSearchPages(query, started, songPage)
  const related = useSearchPages(query, !!query, playlistPage)
  const artistList = useMemo(() => collectEntries('artist', query, artists.items, tracks.items), [query, artists.items, tracks.items])
  const albumList = useMemo(() => collectEntries('album', query, albums.items, tracks.items), [query, albums.items, tracks.items])

  // The shared lists expose data/status setters but no scroll ref. Rebind cached pages after a tab reselect.
  useLayoutEffect(() => {
    list.current?.setList(tracks.items, music.listInfos.all.page > 1)
  }, [tracks.items, type, scrollRequest, preview])
  useLayoutEffect(() => {
    list.current?.setStatus(tracks.status)
  }, [tracks.status, type, scrollRequest, preview])
  useLayoutEffect(() => {
    playlistList.current?.setList(related.items)
    playlistList.current?.setStatus(related.status)
  }, [related.items, related.status, type, scrollRequest, preview])

  if (preview || type == 'best') {
    return <UnifiedResults key={preview} query={query} top={top} scrollRequest={scrollRequest}
      library={library} preview={preview} onSubmit={onSubmit} tracks={tracks.items} artistList={artistList} albumList={albumList}
      playlists={related.items} onType={onType}
      loading={tracks.status == 'loading' || artists.status == 'loading' || albums.status == 'loading' || related.status == 'loading'}
      failed={tracks.status == 'error'} onRetry={() => { tracks.load() }} />
  }
  if (type == 'songlist') {
    return <Songlist ref={playlistList} key={scrollRequest} top={top}
      onRefresh={() => { related.load(true) }} onLoadMore={() => { related.load() }} />
  }
  if (type == 'artist' || type == 'album') {
    const category = type == 'artist' ? artists : albums
    const items = type == 'artist' ? artistList : albumList
    const fromTracks = category.status == 'error' && !!items.length
    return <CatalogList key={type + scrollRequest} items={items} top={top} onOpen={openEntry}
      status={fromTracks ? tracks.status == 'refreshing' ? 'loading' : tracks.status : category.status}
      onMore={fromTracks ? () => { tracks.load() } : () => { void category.load() }} />
  }
  return (
    <OnlineList ref={list} key={scrollRequest} variant="search" rowType="medium" selectionHidden={editing} checkHomePagerIdle
      progressViewOffset={top} ListHeaderComponent={<View style={{ height: top }} />}
      onRefresh={() => { tracks.load(true) }} onLoadMore={() => { tracks.load() }} />
  )
}
