import { artists, normalize, songKey, type Song } from '@/core/search/catalog'
import { type ListeningRecord } from '@/core/player/listening'
import { genreName, trackCategory } from './attributes'
import { getTasteSeedSync, loadTasteSeed } from './tasteOnboarding'

void loadTasteSeed().catch(error => { console.warn('Taste seed unavailable, using listening history', error) })

export const DAILY_SIZE = 30

type Weights = Map<string, { label: string, weight: number }>
const names = (credits = '') => credits.split(/[、，,/&;；]/).map(item => item.trim()).filter(Boolean)
const add = (weights: Weights, label: string, score: number) => {
  if (!label) return
  const key = normalize(label)
  weights.set(key, { label, weight: (weights.get(key)?.weight ?? 0) + score })
}
const leaders = (weights: Weights) => [...weights.values()].filter(item => item.weight > 0)
  .sort((a, b) => b.weight - a.weight).map(item => item.label)
const affinity = (weights: Weights, label: string) => Math.tanh((weights.get(normalize(label))?.weight ?? 0) / 8)
const genreOf = (song: LX.Music.MusicInfo) => genreName(song.meta.genre ?? '') || (song.meta.genre ?? '')

// Explicit saves persist. Time, replays and early skips decay with a four-week half-life.
export const listeningProfile = (recent: LX.Music.MusicInfo[], favorites: LX.Music.MusicInfo[], downloads: Song[],
  history: ListeningRecord[], now = Date.now()) => {
  const performers: Weights = new Map()
  const composers: Weights = new Map()
  const genres: Weights = new Map()
  const categories: Weights = new Map()
  const familiar = new Set<string>()
  const seed = getTasteSeedSync()
  // Start below a favorite (5 points) and halve the prior after ten distinct tracks.
  const weight = 2.5 / (1 + history.length / 10)
  for (const artist of seed.artists) add(performers, artist, weight)
  for (const genre of seed.genres) add(genres, genreName(genre) || genre, weight)
  const addSong = (song: LX.Music.MusicInfo, points: number) => {
    familiar.add(songKey(song))
    for (const name of artists(song)) add(performers, name, points)
    for (const name of names(song.meta.composer)) add(composers, name, points)
    add(genres, genreOf(song), points)
    add(categories, trackCategory(song), points)
  }
  for (const { song, ms, count, skipped, completed, lastAt } of history) {
    const decay = 2 ** (-Math.max(0, now - lastAt) / (28 * 86400000))
    const time = Math.log1p(ms / 60000)
    const replays = Math.log1p(Math.max(0, count - skipped - 1)) * Math.min(1, ms / (count * 30000))
    const points = 2 * time + 1.5 * replays + 2 * completed / count - 2 * skipped / count
    addSong(song, decay * Math.min(12, points))
  }
  // Pre-upgrade history has no measured duration. It must not cancel a known skip.
  recent.forEach((song, index) => {
    if (!familiar.has(songKey(song))) addSong(song, 2 / (index + 1))
  })
  favorites.forEach(song => { addSong(song, 5) })
  downloads.forEach(song => { addSong(song, 2) })
  const seeds = leaders(performers).slice(0, 3)
  const genre = leaders(genres)[0]
  const category = leaders(categories)[0]
  const composer = leaders(composers).find(name => !seeds.some(artist => normalize(artist) == normalize(name)))
  return { performers, composers, genres, categories, familiar, seeds, genre, category, composer }
}

type Profile = ReturnType<typeof listeningProfile>

// Shuffle consistently within the local day, independent of request completion order.
const dailyScore = (key: string) => {
  let hash = 2166136261
  for (let i = 0; i < key.length; i++) hash = Math.imul(hash ^ key.charCodeAt(i), 16777619)
  return (hash >>> 0) / 4294967296
}

export const dailyTracks = (day: string, profile: Profile, pool: Song[], previous: Song[], composerPicks = new Set<string>()) => {
  const yesterday = new Set(previous.map(songKey))
  const seen = new Set<string>()
  const candidates = []
  for (const song of pool) {
    const key = songKey(song)
    if (seen.has(key)) continue
    seen.add(key)
    const singers = artists(song).map(normalize)
    const performer = singers.length ? Math.max(...singers.map(name => affinity(profile.performers, name))) : 0
    const composer = Math.max(0, ...names(song.meta.composer).map(name => affinity(profile.composers, name)))
    // A credited composer may also perform. Keep this weaker than a real composing credit.
    const crossover = Math.max(0, ...singers.map(name => affinity(profile.composers, name)))
    const label = genreOf(song)
    const genre = affinity(profile.genres, label)
    const category = affinity(profile.categories, trackCategory(song))
    // A curated collection is a weaker signal than a writing credit on the song itself.
    const curated = composerPicks.has(key) && !song.meta.composer
    const related = curated && profile.composer ? affinity(profile.composers, profile.composer) : 0
    const relevance = performer + 0.8 * composer + 0.3 * crossover + 0.5 * related + 0.75 * genre + 0.5 * category
    const score = relevance + 0.45 * dailyScore(day + key) - Number(yesterday.has(key)) * 2 - Number(profile.familiar.has(key)) * 3
    candidates.push({
      song,
      singers,
      label,
      curated,
      album: normalize(song.meta.albumName || ''),
      score,
      discovery: performer <= 0 && genre <= 0 && composer <= 0 && category <= 0 && !curated,
    })
  }

  // Greedily diversify each next pick. Every fifth slot favors discovery. Soft limits
  // keep small catalogs playable without repeating a track to pad the daily mix.
  const selected: Song[] = []
  const counts = new Map<string, number>()
  const albums = new Map<string, number>()
  const styles = new Map<string, number>()
  let fromComposer = 0
  let last: string[] = []
  while (selected.length < DAILY_SIZE && candidates.length) {
    let best = -Infinity
    let index = 0
    const explore = selected.length % 5 == 4
    for (let i = 0; i < candidates.length; i++) {
      const item = candidates[i]
      const artistCount = Math.max(0, ...item.singers.map(name => counts.get(name) ?? 0))
      const consecutive = item.singers.some(name => last.includes(name))
      const albumCount = albums.get(item.album) ?? 0
      const sameGenre = styles.get(item.label) ?? 0
      const saturation = Math.max(0, sameGenre - 6) * 0.1 + (item.curated ? fromComposer * 0.12 : 0)
      const score = item.score - artistCount * 0.38 - albumCount * 0.75 - Number(consecutive) * 2 -
        saturation + (explore && item.discovery ? 1.1 : 0)
      if (score > best) {
        best = score
        index = i
      }
    }
    const [pick] = candidates.splice(index, 1)
    selected.push(pick.song)
    last = pick.singers
    for (const name of last) counts.set(name, (counts.get(name) ?? 0) + 1)
    if (pick.label) styles.set(pick.label, (styles.get(pick.label) ?? 0) + 1)
    if (pick.curated) fromComposer++
    if (pick.album) albums.set(pick.album, (albums.get(pick.album) ?? 0) + 1)
  }
  return selected
}
