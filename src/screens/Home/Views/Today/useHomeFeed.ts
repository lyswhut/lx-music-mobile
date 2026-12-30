import { useCallback, useEffect, useRef, useState } from 'react'
import { AppState } from 'react-native'
import { getHomeChart, NEW_RELEASES } from '@/core/leaderboard'
import { hasDislike } from '@/core/dislikeList'
import { getList } from '@/core/songlist'
import { getData, saveData } from '@/plugins/storage'
import { useComponentIds, useNavActiveId } from '@/store/common/hook'
import { type ListInfoItem } from '@/store/songlist/state'
import { log } from '@/utils/log'

const refreshInterval = 90_000
const snapshotKey = 'home.feed.snapshot'

interface HomeSnapshot {
  sort: 'new' | 'hot'
  playlists: ListInfoItem[]
  songs: LX.Music.MusicInfoOnline[]
  chart: ReturnType<typeof currentChart>
  day: string
  savedAt: number
}

const currentChart = (hour: number) => {
  if (hour >= 6 && hour < 12) return { id: NEW_RELEASES, title: 'daily_morning' } as const
  if (hour >= 12 && hour < 18) return { id: 'wy__19723756', title: 'daily_rising' } as const
  return { id: 'wy__3778678', title: 'daily_hot' } as const
}

export const localDay = (date: Date) =>
  [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')

const validPlaylist = (item: ListInfoItem) => item?.name && item.img && item.id && item.total != '0'

const rotate = <T,>(items: T[], count: number) => {
  const step = Math.min(count, Math.floor(items.length / 2))
  return [...items.slice(step), ...items.slice(0, step)]
}

export default (sort: HomeSnapshot['sort'] | undefined, count: number) => {
  const page = useNavActiveId()
  const screens = useComponentIds()
  const [foreground, setForeground] = useState(AppState.currentState == 'active')
  const visible = foreground && page == 'nav_today' && Object.keys(screens).length == 1
  const [playlists, setPlaylists] = useState<ListInfoItem[]>([])
  const [day, setDay] = useState(() => localDay(new Date()))
  const [chart, setChart] = useState(() => currentChart(new Date().getHours()))
  const [songs, setSongs] = useState<LX.Music.MusicInfoOnline[]>([])
  const snapshot = useRef({ playlists, songs, chart, day })
  const [loadedSort, setLoadedSort] = useState<HomeSnapshot['sort']>()
  const nextPage = useRef(1)
  const moreSongs = useCallback(() => { setSongs(songs => rotate(songs, 5)) }, [])
  const [refreshing, setRefreshing] = useState(false)
  const [failed, setFailed] = useState(false)
  const [loading, setLoading] = useState(true)
  const lastFetch = useRef(0)
  const request = useRef<symbol>()

  const refresh = useCallback((manual = true) => {
    if (!sort || loadedSort != sort) return
    if (request.current) {
      if (manual) setPlaylists(items => rotate(items, count))
      return
    }
    const token = Symbol('refreshHome')
    request.current = token
    lastFetch.current = Date.now()
    setRefreshing(manual)
    setFailed(false)
    const date = new Date()
    const today = localDay(date)
    setDay(today)
    const board = currentChart(date.getHours())
    const number = manual ? nextPage.current : 1
    const collection = getList(sort == 'hot' ? 'wy' : 'kw', '', sort, number, true).then(({ list, total, limit }) => {
      const valid = list.filter(validPlaylist)
      if (!valid.length) throw new Error('Empty playlist feed')
      if (request.current != token) return
      snapshot.current.playlists = valid
      nextPage.current = number < Math.min(8, Math.ceil(total / limit)) ? number + 1 : 1
      setPlaylists(previous => {
        if (!manual || !previous.length) return valid
        const seen = new Set(previous.slice(0, count).map(item => item.id))
        const fresh = valid.filter(item => !seen.has(item.id))
        if (!fresh.length) return rotate(previous, count)
        return [...fresh, ...valid.filter(item => seen.has(item.id))]
      })
    })
    const releases = getHomeChart(board.id).then(list => {
      const allowed = list.filter(song => !hasDislike(song))
      if (!allowed.length) throw new Error('Empty chart')
      if (request.current != token) return
      snapshot.current = { ...snapshot.current, songs: allowed, chart: board, day: today }
      setChart(board)
      setSongs(previous => manual && previous[0]?.id == allowed[0].id ? rotate(allowed, 5) : allowed)
    })
    // Each rail renders as soon as its source replies. A partial refresh
    // leaves the previous successful data in the other rail.
    void Promise.allSettled([collection, releases]).then(results => {
      if (request.current != token) return
      request.current = undefined
      setLoading(false)
      setRefreshing(false)
      if (results[0].status == 'rejected') {
        nextPage.current = 1
        if (manual) setPlaylists(items => rotate(items, count))
      }
      const { playlists, songs } = snapshot.current
      setFailed((manual || !playlists.length || !songs.length) && results.some(r => r.status == 'rejected'))
      if (results.some(r => r.status == 'fulfilled')) {
        void saveData(snapshotKey, { ...snapshot.current, sort, savedAt: Date.now() })
          .catch(error => { log.error('Failed to save home feed', error) })
      }
    })
  }, [sort, count, loadedSort])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state == 'active') lastFetch.current = 0
      setForeground(state == 'active')
    })
    return () => { subscription.remove() }
  }, [])

  useEffect(() => {
    if (!sort) return
    let active = true
    lastFetch.current = 0
    nextPage.current = 1
    snapshot.current.playlists = []
    setLoadedSort(undefined)
    setPlaylists([])
    setLoading(true)
    void getData<HomeSnapshot>(snapshotKey).then(saved => {
      if (!active || saved?.sort != sort || !saved.chart?.id || !saved.chart.title || !saved.day ||
        !Array.isArray(saved.playlists) || !Array.isArray(saved.songs)) return
      const playlists = saved.playlists.filter(validPlaylist)
      const songs = saved.songs.filter(song => song?.id && song.name && song.meta?.songId != null && !hasDislike(song))
      if (!playlists.length && !songs.length) return
      snapshot.current = { playlists, songs, chart: saved.chart, day: saved.day }
      setPlaylists(playlists)
      setSongs(songs)
      setChart(saved.chart)
      setLoading(false)
    }, error => { log.error('Failed to read home feed', error) }).finally(() => {
      if (active) setLoadedSort(sort)
    })
    return () => {
      active = false
      request.current = undefined
    }
  }, [sort])

  useEffect(() => {
    if (!visible || !sort) return
    if (Date.now() - lastFetch.current >= refreshInterval) refresh(false)
    const timer = setInterval(() => { refresh(false) }, refreshInterval)
    global.app_event.on('refreshHome', refresh)
    return () => {
      clearInterval(timer)
      global.app_event.off('refreshHome', refresh)
    }
  }, [visible, sort, refresh])

  return { playlists, songs, chart, day, moreSongs, loading, failed, refreshing, refresh, visible }
}
