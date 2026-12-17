import { type Source } from '@/store/search/music/state'
import { deduplicationList, toNewMusicInfo } from '@/utils'
import music from '@/utils/musicSdk'
import kgAlbum from '@/utils/musicSdk/kg/album'
import kwAlbum from '@/utils/musicSdk/kw/album'
import mgAlbum from '@/utils/musicSdk/mg/album'

export type Song = LX.Music.MusicInfoOnline
export type CatalogType = 'artist' | 'album'
export type Entry = {
  source: LX.OnlineSource
  name: string
  author: string
  img?: string
  topAlbum?: boolean
} & ({ type: 'album', id: string } | { type: 'artist', id?: string })
export interface CatalogPage {
  list: Entry[]
  more: boolean
}

export const normalize = (name: string) => name.toLowerCase().replace(/\s+/g, '')
// Recognize album editions such as "Abbey Road (Remastered)" without merging different editions.
export const matchesTitle = (item: Entry, term: string) => {
  const name = normalize(item.name)
  return name == term || (item.type == 'album' && name.startsWith(term) && ['(', '（', '['].includes(name.charAt(term.length)))
}
export const artists = (song: LX.Music.MusicInfo) => song.singer.split('、').map(name => name.trim()).filter(Boolean)
export const songKey = (song: LX.Music.MusicInfo) => normalize(song.name) + '\n' + normalize(song.singer)
const entryKey = (item: Entry) => normalize(item.name) + '\n' + normalize(item.author)

export const bestTracks = (tracks: Song[]) => {
  const selected = new Map<string, Song>()
  const quality = ({ meta }: Song) => {
    const audio = meta.qualitys.some(q => q.type != '128k') ? 2 : meta.qualitys.length
    return audio * 4 + (meta.albumId && meta.albumName ? 2 : 0) + Number(!!meta.picUrl)
  }
  for (const song of tracks) {
    const key = songKey(song)
    const previous = selected.get(key)
    if (!previous || quality(song) > quality(previous)) selected.set(key, song)
  }
  return [...selected.values()]
}

export const catalogSources = (source: Source) => {
  const supported = ['wy', 'tx'] as const
  return supported.filter(id => source == 'all' || id == source)
}

export const searchCatalog = async(source: 'wy' | 'tx', query: string, type: CatalogType, page: number): Promise<CatalogPage> =>
  music[source].musicSearch.searchCatalog(query, type, page, 24)

// Sources without catalog search can still expose the artists and albums credited on their tracks.
export const collectEntries = (type: CatalogType, query: string, catalog: Entry[], tracks: Song[]) => {
  const entries = [...catalog]
  for (const song of tracks) {
    if (type == 'artist') {
      for (const name of artists(song)) {
        entries.push({ type, name, author: '', source: song.source })
      }
    } else if (song.meta.albumName && song.meta.albumId) {
      entries.push({
        type,
        name: song.meta.albumName,
        author: song.singer,
        source: song.source,
        id: String(song.meta.albumId),
        img: song.meta.picUrl ?? undefined,
      })
    }
  }
  const term = normalize(query)
  const score = (item: Entry) => matchesTitle(item, term) ? item.topAlbum ? 2 : 1 : 0
  const names = new Set<string>()
  const ids = new Set<string>()
  return entries.filter(item => {
    const key = entryKey(item)
    const id = item.source + ':' + item.id
    if (names.has(key) || (item.id && ids.has(id))) return false
    names.add(key)
    if (item.id) ids.add(id)
    return true
  }).sort((a, b) => score(b) - score(a))
}

const matchesArtist = (song: Song, name: string) => artists(song).some(artist => normalize(artist) == normalize(name))

// A same-title release by another artist must not displace the song's own album.
export const bestEntries = (query: string, song: Song, artists: Entry[], albums: Entry[]) => {
  const term = normalize(query)
  const artist = artists.find(item => matchesTitle(item, term))
  const album = albums.find(item => matchesTitle(item, term))
  const release = albums.find(item => (item.source == song.source && item.id == song.meta.albumId) ||
    (song.meta.albumName && normalize(item.name) == normalize(song.meta.albumName) && matchesArtist(song, item.author)))
  if (normalize(song.name) == term) {
    if (album?.topAlbum && !matchesArtist(song, album.author)) return { first: album }
    const sameTitle = albums.find(item => matchesTitle(item, term) && matchesArtist(song, item.author))
    return { extra: sameTitle ?? release }
  }
  if (artist) {
    const byArtist = albums.find(item => normalize(item.author) == term)
    return { first: artist, extra: byArtist ?? release }
  }
  if (album) return { first: album }
  return { extra: release }
}

const loadTracks = async({ source, type, name, id }: Entry) => {
  if (type == 'artist') {
    if (source == 'wy' && id) return music.wy.musicSearch.catalogTracks(type, id)
    return (await music[source].musicSearch.search(name, 1, 50)).list
  }
  switch (source) {
    case 'tx': return music.tx.musicSearch.albumTracks(id)
    case 'kw': return (await kwAlbum.getAlbumListDetail(id, 1)).list
    case 'kg': return (await kgAlbum.getAlbumDetail(id)).list
    case 'mg': return (await mgAlbum.getAlbumDetail(id)).list
    case 'wy': return music.wy.musicSearch.catalogTracks(type, id)
  }
}

export const entryTracks = async(entry: Entry, matches: Song[]) => {
  const related = (song: Song) => entry.type == 'artist'
    ? matchesArtist(song, entry.name)
    : song.source == entry.source && String(song.meta.albumId) == entry.id
  const local = matches.filter(related)
  const rows: unknown[] = await loadTracks(entry).catch((error: unknown) => {
    if (!local.length) throw error
    return []
  })
  let tracks = rows.map(row => toNewMusicInfo(row) as Song)
  const byName = entry.type == 'artist' && (entry.source != 'wy' || !entry.id)
  if (byName) tracks = tracks.filter(related)
  return { tracks: deduplicationList(tracks.length ? tracks : local), partial: byName || (!tracks.length && !!local.length) }
}
