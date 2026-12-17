import { useSyncExternalStore } from 'react'
import { LIST_IDS } from '@/config/constant'
import { setTempList } from '@/core/list'
import { getData, saveData } from '@/plugins/storage'
import state from '@/store/player/state'
import { toast } from '@/utils/tools'
import { playList, togglePlay } from './player'
import { scheduleAutoLibrarySnapshot } from './systemSync'

const key = 'home.recent.tracks'
export const recentLimit = 50
let tracks: LX.Music.MusicInfo[] = []
const listeners = new Set<() => void>()
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}
export const getRecentTracks = () => tracks
export const useRecentTracks = () => useSyncExternalStore(subscribe, getRecentTracks)

let write = Promise.resolve()
export const replaceRecentTracks = async(next: LX.Music.MusicInfo[]) => {
  const current = next.slice(0, recentLimit)
  tracks = current
  listeners.forEach(notify => { notify() })
  const save = async() => {
    await saveData(key, current)
    scheduleAutoLibrarySnapshot()
  }
  write = write.then(save, save)
  return write
}

const updateTracks = async(next: LX.Music.MusicInfo[]) =>
  replaceRecentTracks(next).catch(() => { toast(global.i18n.t('home_history_error')) })

export const clearRecentTracks = async() => updateTracks([])

export const initRecentTracks = async() => {
  const saved = await getData<LX.Music.MusicInfo[]>(key).catch(() => {
    toast(global.i18n.t('home_history_error'))
    return null
  })
  if (Array.isArray(saved)) tracks = saved.filter(track => track?.id && track.name && track.meta?.songId != null).slice(0, recentLimit)
  const restored = state.playMusicInfo.musicInfo
  if (saved == null && restored) tracks = ['progress' in restored ? restored.metadata.musicInfo : restored]
  listeners.forEach(notify => { notify() })

  // Record only confirmed playback. Retries, buffering and source changes
  // for the same song must not fill the history with duplicates.
  global.app_event.on('playerPlaying', () => {
    const current = state.playMusicInfo.musicInfo
    if (!current) return
    const song = 'progress' in current ? current.metadata.musicInfo : current
    if (tracks[0]?.id == song.id) return
    void updateTracks([song, ...tracks.filter(track => track.id != song.id)])
  })
}

export const playRecent = async(list: LX.Music.MusicInfo[], index: number, origin = key) => {
  if (state.musicInfo.id == list[index].id) {
    togglePlay()
    return
  }
  await setTempList(origin, [...list])
  await playList(LIST_IDS.TEMP, index)
}
