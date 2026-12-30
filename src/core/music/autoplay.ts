import { LIST_IDS } from '@/config/constant'
import { hasDislike } from '@/core/dislikeList'
import { getHomeChart, NEW_RELEASES } from '@/core/leaderboard'
import { getListMusics, setTempList } from '@/core/list'
import { exportListening } from '@/core/player/listening'
import { artists, bestTracks, entryTracks, normalize, songKey, type Song } from '@/core/search/catalog'
import { deduplicationList, toNewMusicInfo } from '@/utils'
import musicSdk from '@/utils/musicSdk'
import { toast } from '@/utils/tools'
import { getDownloadedSongs } from './offline'
import { dailyTracks, listeningProfile } from './recommend'

const artistTracks = async(name: string, source: LX.OnlineSource) => {
  const artist = { type: 'artist', name, author: name } as const
  const result = await entryTracks({ ...artist, source }, [])
    .catch(async() => entryTracks({ ...artist, source: source == 'wy' ? 'tx' : 'wy' }, []))
  return result.tracks
}

const titleTracks = async(title: string, source: LX.OnlineSource): Promise<Song[]> => {
  const { list } = await musicSdk[source].musicSearch.search(title, 1, 20)
  return list.map((row: unknown) => toNewMusicInfo(row) as Song)
}

export const fetchAutoplayTracks = async(seed?: LX.Music.MusicInfo | null, excludeIds?: Iterable<string>, limit = 12): Promise<Song[]> => {
  if (limit <= 0) return []
  const excluded = new Set(excludeIds)
  const favorites = await getListMusics(LIST_IDS.LOVE)
  const profile = listeningProfile([], favorites, getDownloadedSongs(), exportListening())
  const source = seed && seed.source != 'local' ? seed.source : 'wy'
  const performers = seed ? artists(seed) : []
  const title = seed?.name.split(/[(（【[]/, 1)[0].trim()
  if (seed) {
    excluded.add(seed.id)
    excluded.add(songKey(seed))
    // Give the chosen artist a place in the mix even on a first listen.
    for (const label of performers) {
      const key = normalize(label)
      profile.performers.set(key, { label, weight: Math.max(10, profile.performers.get(key)?.weight ?? 0) })
    }
  }

  const names = [...new Set([...performers.slice(0, 2), ...profile.seeds])].slice(0, 3)
  const requests = names.map(async name => artistTracks(name, source))
  if (title) requests.push(titleTracks(title, source))
  if (!requests.length) requests.push(getHomeChart(NEW_RELEASES))
  const results = await Promise.allSettled(requests)
  const pool = results.flatMap(result => result.status == 'fulfilled' ? result.value : [])
  const allowed = pool.filter(song => !excluded.has(song.id) && !excluded.has(songKey(song)) && !hasDislike(song))
  const candidates = deduplicationList(bestTracks(allowed))
  const ranked = dailyTracks(seed?.id ?? new Date().toDateString(), profile, candidates, [])
  return ranked.slice(0, limit)
}

let radioRequest = 0
export const cancelTrackRadio = () => { radioRequest++ }

export const startTrackRadio = async(song: LX.Music.MusicInfo): Promise<boolean> => {
  const request = ++radioRequest
  try {
    const [tracks, { playList }] = await Promise.all([fetchAutoplayTracks(song), import('@/core/player/player')])
    if (request != radioRequest) return false
    if (tracks.length) {
      await setTempList('radio__' + song.id, [song, ...tracks], global.i18n.t('autoplay_title'))
      if (request != radioRequest) return false
      await playList(LIST_IDS.TEMP, 0)
      toast(global.i18n.t('autoplay_started', { name: song.name }))
      return true
    }
  } catch (error) {
    console.warn('Unable to start track radio', error)
  }
  toast(global.i18n.t('autoplay_empty'))
  return false
}
