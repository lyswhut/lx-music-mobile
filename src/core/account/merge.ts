import type { Atmosphere } from '@/core/homeLayout'
import type { TasteSeed } from '@/core/music/tasteOnboarding'
import type { ListeningRecord } from '@/core/player/listening'

export interface Snapshot {
  version: 1
  settings: Partial<LX.AppSetting>
  fontSize: number
  atmosphere: Atmosphere
  taste: TasteSeed
  library: Pick<LX.List.ListDataFull, 'defaultList' | 'loveList' | 'userList'>
  pinned: string[]
  covers: Record<string, string>
  dislikes: string[]
  recent: LX.Music.MusicInfo[]
  listening: ListeningRecord[]
}

export const same = (a: unknown, b: unknown) => a === b || JSON.stringify(a) === JSON.stringify(b)
export const orderCovers = (covers: Snapshot['covers']) =>
  Object.fromEntries(Object.keys(covers).sort().map(id => [id, covers[id]]))
export const orderListening = (a: ListeningRecord, b: ListeningRecord) =>
  a.song.id === b.song.id ? 0 : a.song.id > b.song.id ? 1 : -1

// First sync uses the server preferences. Later edits are compared per field.
const mergeFields = <T extends object>(base: T | undefined, local: T, remote: T): T => {
  const result = { ...local, ...remote }
  if (!base) return result
  for (const key of Object.keys(result) as Array<keyof T>) {
    if (same(local[key], base[key])) {
      if (!(key in remote)) delete result[key]
    } else if (key in local) result[key] = local[key]
    else if (same(remote[key], base[key])) delete result[key]
  }
  return result
}

// A deletion wins over an unchanged item, but never drops a concurrent edit.
const mergeItems = <T>(
  base: T[] = [], local: T[], remote: T[], id: (item: T) => string,
  conflict: (base: T | undefined, local: T, remote: T) => T = (before, left, right) => before ? left : right,
) => {
  if (same(local, base)) return remote
  if (same(remote, base) || same(local, remote)) return local
  const index = (items: T[]) => new Map(items.map(item => [id(item), item]))
  const original = index(base)
  const left = index(local)
  const right = index(remote)
  const localOrder = base.length && !same([...original.keys()], [...left.keys()])
  const keys = localOrder ? [...left.keys(), ...right.keys()] : [...right.keys(), ...left.keys()]
  const result: T[] = []
  for (const key of new Set(keys)) {
    const before = original.get(key)
    const a = left.get(key)
    const b = right.get(key)
    const next = same(a, before) ? b : same(b, before) ? a
      : a === undefined ? b : b === undefined ? a : conflict(before, a, b)
    if (next !== undefined) result.push(next)
  }
  return result
}

const byId = (item: { id: string }) => item.id
const byValue = (value: string) => value
const mergePlaylist = (base: LX.List.UserListInfoFull | undefined, local: LX.List.UserListInfoFull, remote: LX.List.UserListInfoFull) => ({
  ...mergeFields<LX.List.UserListInfo>(base, local, remote),
  list: mergeItems(base?.list, local.list, remote.list, byId),
})

export const mergeSnapshots = (base: Snapshot | null, local: Snapshot, remote: Snapshot): Snapshot => {
  const userList = mergeItems(base?.library.userList, local.library.userList, remote.library.userList, byId, mergePlaylist)
  const ids = new Set(['default', 'love', ...userList.map(byId)])
  const covers = mergeFields(base?.covers, local.covers, remote.covers)
  for (const key of Object.keys(covers)) {
    if (!ids.has(key)) delete covers[key]
  }
  const listening = mergeItems(base?.listening, local.listening, remote.listening, item => item.song.id,
    (_, a, b) => (a.lastAt == b.lastAt ? a.ms > b.ms : a.lastAt > b.lastAt) ? a : b)
  const played = new Map(listening.map(record => [record.song.id, record.lastAt]))
  const recent = mergeItems(base?.recent, local.recent, remote.recent, byId)
  return {
    version: 1,
    settings: mergeFields(base?.settings, local.settings, remote.settings),
    fontSize: base && local.fontSize != base.fontSize ? local.fontSize : remote.fontSize,
    atmosphere: mergeFields(base?.atmosphere, local.atmosphere, remote.atmosphere),
    taste: {
      artists: mergeItems(base?.taste.artists, local.taste.artists, remote.taste.artists, byValue),
      genres: mergeItems(base?.taste.genres, local.taste.genres, remote.taste.genres, byValue),
    },
    library: {
      defaultList: mergeItems(base?.library.defaultList, local.library.defaultList, remote.library.defaultList, byId),
      loveList: mergeItems(base?.library.loveList, local.library.loveList, remote.library.loveList, byId),
      userList,
    },
    pinned: mergeItems(base?.pinned, local.pinned, remote.pinned, byValue).filter(id => ids.has(id)),
    covers: orderCovers(covers),
    dislikes: mergeItems(base?.dislikes, local.dislikes, remote.dislikes, byValue),
    recent: [...recent].sort((a, b) => (played.get(b.id) ?? 0) - (played.get(a.id) ?? 0)).slice(0, 50),
    listening: [...listening].sort(orderListening),
  }
}
