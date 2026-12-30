import { artists, normalize, songKey } from '@/core/search/catalog'
import { type ListeningRecord, type Totals } from '@/core/player/listening'
import { dateFormat } from '@/utils/common'

export type Category = 'tracks' | 'artist' | 'lists' | 'source'
export type Order = 'ms' | 'count'
export type TimeRange = '7d' | '30d' | 'year' | 'all'
export interface Track extends Totals {
  song: LX.Music.MusicInfo
}

export interface Rank extends Totals {
  id: string
  name: string
  tracks: Track[]
}

// Carry rounding across playlists so their whole play counts add up to the range total.
const apportion = (total: number, selected: number) => {
  const ratio = total ? selected / total : 0
  let remainder = 0
  return (value: number) => {
    const exact = value * ratio + remainder
    const rounded = Math.round(exact)
    remainder = exact - rounded
    return rounded
  }
}

export const filterByRange = (history: ListeningRecord[], range: TimeRange): ListeningRecord[] => {
  if (range == 'all') return history
  const now = new Date(Date.now())
  const start = new Date(now.getFullYear(), range == 'year' ? 0 : now.getMonth(), range == '7d' ? now.getDate() - 6 : 1)
  const first = dateFormat(start, 'Y-M-D')
  const today = dateFormat(now, 'Y-M-D')
  const result: ListeningRecord[] = []
  for (const record of history) {
    if (!record.daily) {
      if (record.lastAt >= start.getTime()) result.push(record)
      continue
    }
    let ms = 0
    let count = 0
    const hours = [0, 0, 0, 0]
    for (const key in record.daily) {
      if (key < first || key > today) continue
      const day = record.daily[key]
      ms += day.ms
      count += day.count
      if (day.hours) {
        for (let i = 0; i < hours.length; i++) hours[i] += day.hours[i]
      } else if (day.ms && record.hours && record.ms) {
        for (let i = 0; i < hours.length; i++) hours[i] += record.hours[i] * day.ms / record.ms
      }
    }
    if (!ms && !count) continue
    if (ms == record.ms && count == record.count) {
      result.push(record)
      continue
    }
    const scaleMs = apportion(record.ms, ms)
    const scaleCount = apportion(record.count, count)
    const byList = record.byList.map(list => ({
      ...list, ms: scaleMs(list.ms), count: scaleCount(list.count),
    })).filter(list => list.ms || list.count)
    result.push({ ...record, ms, count, hours, byList })
  }
  return result
}

export const rhythmSummary = (history: ListeningRecord[]) => {
  const hours = [0, 0, 0, 0]
  for (const record of history) {
    if (!record.hours) continue
    for (let i = 0; i < hours.length; i++) hours[i] += record.hours[i]
  }
  const total = hours.reduce((sum, ms) => sum + ms, 0)
  return hours.map(ms => ({ ms, percent: total ? 100 * ms / total : 0 }))
}

const sortBy = (order: Order) => (a: Totals, b: Totals) => b[order] - a[order] || b.ms - a.ms || b.count - a.count

export const rankTracks = (tracks: Track[], order: Order): Rank[] => {
  const rows = new Map<string, Rank>()
  for (const item of tracks) {
    const id = songKey(item.song)
    const existing = rows.get(id)
    if (existing) {
      existing.ms += item.ms
      existing.count += item.count
      existing.tracks.push(item)
    } else rows.set(id, { id, name: item.song.name, ms: item.ms, count: item.count, tracks: [item] })
  }
  return [...rows.values()].sort(sortBy(order))
}

export const rankings = (history: ListeningRecord[], category: Category, order: Order) => {
  if (category == 'tracks') return rankTracks(history, order)
  const groups = new Map<string, Rank>()
  const add = (id: string, name: string, track: Track) => {
    let group = groups.get(id)
    if (!group) {
      group = { id, name, tracks: [], ms: 0, count: 0 }
      groups.set(id, group)
    }
    group.ms += track.ms
    group.count += track.count
    group.tracks.push(track)
  }
  for (const item of history) {
    if (category == 'artist') {
      for (const name of new Set(artists(item.song))) add(normalize(name), name, item)
    } else if (category == 'lists') {
      // Attribute only the time actually started from this playlist, even when the same
      // song is also saved to other playlists.
      for (const list of item.byList) add(list.id, list.name ?? '', { song: item.song, ms: list.ms, count: list.count })
    } else add(item.song.source, item.song.source, item)
  }
  return [...groups.values()].sort(sortBy(order))
}

export const listeningTime = (ms: number) => {
  const seconds = Math.floor(ms / 1000)
  const digits = (value: number) => String(value).padStart(2, '0')
  const hours = Math.floor(seconds / 3600)
  return (hours ? hours + ':' : '') + digits(Math.floor(seconds / 60) % 60) + ':' + digits(seconds % 60)
}
