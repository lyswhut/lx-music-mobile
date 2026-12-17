import { useSyncExternalStore } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { toast } from '@/utils/tools'

const key = 'library.pinned.playlists'
const listeners = new Set<() => void>()
let pinned: string[] = []
let loaded = false
let pending = Promise.resolve()

const publish = (ids: string[]) => {
  loaded = true
  pinned = ids
  listeners.forEach(notify => { notify() })
}

const isPlaylistIds = (ids: unknown): ids is string[] =>
  Array.isArray(ids) && ids.every(id => typeof id == 'string' && id.length > 0)

const load = async() => {
  if (loaded) return
  const value = await AsyncStorage.getItem(key)
  const ids: unknown = value == null ? [] : JSON.parse(value)
  if (!isPlaylistIds(ids)) throw new Error('Invalid pinned playlists')
  publish(ids)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  if (!loaded) pending = pending.then(load).catch(() => { toast(global.i18n.t('load_failed')) })
  return () => { listeners.delete(listener) }
}

export const usePinnedPlaylists = (): string[] => useSyncExternalStore(subscribe, () => pinned)
export const isPinnedPlaylist = (id: string) => pinned.includes(id)

export const togglePinPlaylist = async(id: string) => {
  // Serialize the initial read and each read-modify-write, even on rapid taps.
  pending = pending.then(async() => {
    await load()
    const next = isPinnedPlaylist(id) ? pinned.filter(item => item != id) : [...pinned, id]
    await AsyncStorage.setItem(key, JSON.stringify(next))
    publish(next)
  }).catch(() => { toast(global.i18n.t('library_save_error')) })
  return pending
}
