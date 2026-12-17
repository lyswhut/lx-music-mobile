import { useEffect, useMemo, useState } from 'react'
import AsyncStorage from '@react-native-async-storage/async-storage'
import { coverUrl } from '@/utils/cover'
import { readPic } from '@/utils/localMediaMetadata'
import { toast } from '@/utils/tools'

const prefix = 'playlist.cover.'
const key = (id: string) => prefix + id
const listeners = new Set<(id: string, uri: string | null) => void>()

export const savePlaylistCover = async(id: string, uri: string | null) => {
  if (uri) await AsyncStorage.setItem(key(id), uri)
  else await AsyncStorage.removeItem(key(id))
  listeners.forEach(notify => { notify(id, uri) })
}

export const removePlaylistCovers = async(ids: string[]) => AsyncStorage.multiRemove(ids.map(key))

export const exportPlaylistCovers = async(): Promise<Record<string, string>> => {
  const keys = (await AsyncStorage.getAllKeys()).filter(key => key.startsWith(prefix))
  if (!keys.length) return {}
  const entries: Array<[string, string]> = []
  for (const [key, uri] of await AsyncStorage.multiGet(keys)) {
    if (uri) entries.push([key.slice(prefix.length), uri])
  }
  return Object.fromEntries(entries)
}

export const importPlaylistCovers = async(covers: Record<string, string>) => {
  if (!covers || typeof covers != 'object' || Array.isArray(covers)) {
    console.warn('Invalid playlist covers backup')
    return
  }
  const entries = Object.entries(covers).filter(([id, uri]) => id && typeof uri == 'string' && uri.trim())
  if (!entries.length) return
  await AsyncStorage.multiSet(entries.map(([id, uri]) => [key(id), uri]))
  for (const [id, uri] of entries) listeners.forEach(notify => { notify(id, uri) })
}

export const usePlaylistCover = (id: string, first?: LX.Music.MusicInfo) => {
  const [cover, setCover] = useState<{ id: string, uri: string | null }>()
  useEffect(() => {
    if (!id) return
    let current = true
    const update = (target: string, uri: string | null) => {
      if (id != target) return
      current = false
      setCover({ id, uri })
    }
    listeners.add(update)
    void AsyncStorage.getItem(key(id)).then(uri => {
      if (current) setCover({ id, uri })
    }, () => { toast(global.i18n.t('library_cover_error')) })
    return () => {
      current = false
      listeners.delete(update)
    }
  }, [id])
  const custom = cover?.id == id ? cover.uri : null
  const artwork = coverUrl(first?.meta.picUrl, 220)
  const file = first?.source == 'local' && !artwork ? first.meta.filePath : undefined
  const [embedded, setEmbedded] = useState<{ file: string, uri: string }>()
  useEffect(() => {
    if (!file) return
    let current = true
    void readPic(file).then(uri => {
      if (current && uri) setEmbedded({ file, uri: uri.startsWith('/') ? 'file://' + uri : uri })
    }, error => {
      // Missing or unreadable artwork uses the same note placeholder as an empty playlist.
      console.warn('No embedded playlist artwork', error)
    })
    return () => { current = false }
  }, [file])
  const initial = file && embedded?.file == file ? embedded.uri : artwork
  return { custom, initial, art: custom ?? initial }
}

export const usePlaylistArtworks = (id: string, tracks: LX.Music.MusicInfo[]) => {
  const { custom, initial } = usePlaylistCover(id, tracks[0])
  const covers = useMemo(() => {
    const urls = new Set<string>()
    if (initial) urls.add(initial)
    for (let i = 1; i < tracks.length && urls.size < 4; i++) {
      const uri = coverUrl(tracks[i].meta.picUrl, 220)
      if (uri) urls.add(uri)
    }
    return [...urls]
  }, [initial, tracks])
  return { custom, covers }
}
