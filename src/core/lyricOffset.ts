import AsyncStorage from '@react-native-async-storage/async-storage'
import { useEffect, useState } from 'react'

const key = (id: string) => `lyric.offset.${id}`
const normalize = (ms: number) => Math.max(-10000, Math.min(10000, Math.round(ms / 500) * 500))
const listeners = new Set<(id: string, offset: number) => void>()

export const getLyricOffset = async(id: string) => {
  const value = await AsyncStorage.getItem(key(id))
  if (value == null) return 0
  const ms = Number(value)
  if (!Number.isFinite(ms)) throw new Error(`Invalid lyric offset for ${id}`)
  return normalize(ms)
}

export const setLyricOffset = async(id: string, ms: number) => {
  const offset = normalize(ms)
  await AsyncStorage.setItem(key(id), String(offset))
  listeners.forEach(notify => { notify(id, offset) })
  global.app_event.lyricOffsetUpdate()
}

export const subscribeLyricOffset = (id: string, update: (ms: number) => void) => {
  let loading = true
  const onChange = (songId: string, offset: number) => {
    if (songId != id) return
    loading = false
    update(offset)
  }
  listeners.add(onChange)
  void getLyricOffset(id).then(offset => {
    if (loading) update(offset)
  }, error => { console.warn('Unable to load lyric offset', error) })
  return () => {
    loading = false
    listeners.delete(onChange)
  }
}

export const useLyricOffset = (id: string | null) => {
  const [value, setValue] = useState<{ id: string, offset: number }>()
  useEffect(() => {
    if (id) return subscribeLyricOffset(id, offset => { setValue({ id, offset }) })
  }, [id])
  return value && value.id == id ? value.offset : 0
}
