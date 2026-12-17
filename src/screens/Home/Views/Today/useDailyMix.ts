import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { LIST_IDS } from '@/config/constant'
import { getBoardsList, getHomeChart } from '@/core/leaderboard'
import { useListening } from '@/core/player/listening'
import { categoryName, genreName } from '@/core/music/attributes'
import { hasDislike } from '@/core/dislikeList'
import { useDownloadedSongs } from '@/core/music/offline'
import { DAILY_SIZE, dailyTracks, listeningProfile } from '@/core/music/recommend'
import { onDailyMixSaved } from '@/core/player/systemSync'
import { bestTracks, entryTracks, normalize, songKey, type Song } from '@/core/search/catalog'
import { getListDetail } from '@/core/songlist'
import { getData, saveData } from '@/plugins/storage'
import { useMusicList } from '@/store/list/hook'
import { type ListInfoItem } from '@/store/songlist/state'
import musicSdk from '@/utils/musicSdk'
import { toast } from '@/utils/tools'

interface DailyMix {
  day: string
  tracks: Song[]
  removed?: string[]
  personalized: boolean
  genre?: string
  algorithm: number
}
const key = 'home.daily.mix'
const algorithm = 3

const byArtist = async(name: string) => {
  const artist = { type: 'artist', name, author: name } as const
  const result = await entryTracks({ ...artist, source: 'wy' }, [])
    .catch(async() => entryTracks({ ...artist, source: 'tx' }, []))
  return bestTracks(result.tracks.filter(song => !hasDislike(song)))
}

const composerPrefix = 'composer:'
const byComposer = async(name: string) => {
  const { list }: { list: ListInfoItem[] } = await musicSdk.wy.songList.search(name + ' 作曲', 1, 10)
  const collection = list.find(item => normalize(item.name).includes(normalize(name)) &&
    /作曲|词曲|詞曲|曲作|作編曲/.test(item.name) && Number(item.total) <= 150)
  if (!collection) return []
  return (await getListDetail(collection.id, 'wy', 1)).list
}

const labelPrefix = 'chart:'
const fromCatalog = async(seed: string) => {
  if (seed.startsWith(composerPrefix)) return byComposer(seed.slice(composerPrefix.length))
  if (!seed.startsWith(labelPrefix)) return byArtist(seed)
  const label = seed.slice(labelPrefix.length)
  const charts = await getBoardsList('wy')
  const board = charts.find(item => genreName(item.name) == label || categoryName(item.name) == label)
  return board ? getHomeChart(board.id, board.name) : []
}

const readMix = async() => {
  const saved = await getData<DailyMix>(key)
  if (!saved || !Array.isArray(saved.tracks) || saved.tracks.length > DAILY_SIZE ||
    (saved.removed !== undefined && !Array.isArray(saved.removed)) ||
    !saved.tracks.every(song => song?.id && song.name && song.meta?.songId != null)) return null
  return saved
}

export default (day: string, visible: boolean, chart: Song[], recent: LX.Music.MusicInfo[]) => {
  const favorites = useMusicList(LIST_IDS.LOVE)
  const downloads = useDownloadedSongs()
  const history = useListening()
  const profile = useMemo(() => listeningProfile(recent, favorites, downloads, history), [recent, favorites, downloads, history])
  const [mix, setMix] = useState<DailyMix | null>()
  const valid = mix?.day == day && mix.algorithm == algorithm && (mix.personalized || !profile.familiar.size) && !mix.tracks.some(hasDislike)
  const sources = useMemo(() => {
    // The artist rail stays live. Extra charts and composer collections are only needed once a day.
    if (valid) return profile.seeds
    const names = [...profile.seeds]
    if (profile.composer) names.push(composerPrefix + profile.composer)
    if (profile.genre) names.push(labelPrefix + profile.genre)
    if (profile.category) names.push(labelPrefix + profile.category)
    return names
  }, [profile, valid])
  const [catalog, setCatalog] = useState<Map<string, Song[]>>(new Map())
  const loading = sources.some(name => !catalog.has(name))

  const write = useRef(Promise.resolve())
  const updateMix = useCallback((next: DailyMix) => {
    setMix(next)
    write.current = write.current.then(async() => {
      await saveData(key, next)
      onDailyMixSaved(next)
    }).catch(() => { toast(global.i18n.t('daily_cache_error')) })
  }, [])

  useEffect(() => { setCatalog(new Map()) }, [day])

  useEffect(() => {
    void readMix().then(setMix, () => {
      toast(global.i18n.t('daily_cache_error'))
      setMix(null)
    })
  }, [])

  useEffect(() => {
    if (!visible || mix === undefined || !chart.length) return
    const missing = sources.filter(name => !catalog.has(name))
    if (!missing.length) return
    let active = true
    void Promise.allSettled(missing.map(fromCatalog)).then(results => {
      if (!active) return
      const updated = new Map<string, Song[]>()
      for (const name of sources) updated.set(name, catalog.get(name) ?? [])
      results.forEach((result, i) => {
        if (result.status == 'fulfilled') updated.set(missing[i], result.value)
      })
      setCatalog(updated)
    })
    return () => { active = false }
  }, [visible, sources, catalog, chart.length, mix])

  useEffect(() => {
    if (!visible || mix === undefined) return
    if (valid) {
      if (mix.tracks.length == DAILY_SIZE) return
      // Older cached mixes can be short. Exclude previously removed tracks across sources.
      const selected = new Set(mix.removed)
      for (const track of mix.tracks) selected.add(songKey(track))
      const pool = [...catalog.values()].flat().concat(chart).filter(track => !selected.has(songKey(track)) && !hasDislike(track))
      const extra = dailyTracks(day, profile, bestTracks(pool), []).slice(0, DAILY_SIZE - mix.tracks.length)
      if (extra.length) updateMix({ ...mix, tracks: [...mix.tracks, ...extra] })
      return
    }
    if (!chart.length || loading) return
    const related = sources.flatMap(name => catalog.get(name)!)
    const personalized = related.length > 0 || profile.familiar.size > 0
    const pool = bestTracks([...related, ...chart].filter(track => !hasDislike(track)))
    const composerPicks = profile.composer ? catalog.get(composerPrefix + profile.composer) : undefined
    const tracks = dailyTracks(day, profile, pool, mix?.tracks ?? [], new Set(composerPicks?.map(songKey)))
    if (tracks.length < DAILY_SIZE) return
    const genre = tracks.some(song => song.meta.genre && song.meta.genre == profile.genre) ? profile.genre : undefined
    updateMix({ day, tracks, personalized, genre, algorithm })
  }, [day, visible, chart, profile, sources, catalog, mix, loading, valid, updateMix])

  const [choice, setChoice] = useState<string>()
  const artists = useMemo(() => {
    const selected = new Set([...profile.familiar, ...(mix?.tracks.map(songKey) ?? [])])
    return profile.seeds.flatMap(name => {
      const tracks = catalog.get(name)?.filter(track => !selected.has(songKey(track)) && !hasDislike(track))
      return tracks?.length ? [{ name, tracks }] : []
    })
  }, [profile, mix, catalog])
  const artist = artists.find(item => item.name == choice) ?? artists[0]
  const nextArtist = artists.length > 1
    ? () => { setChoice(artists[(artists.indexOf(artist) + 1) % artists.length].name) }
    : undefined
  return { mix, artist, nextArtist, loading: loading || mix === undefined }
}
