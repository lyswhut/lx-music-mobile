import { Platform } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'
import TrackPlayer, { Event, State } from 'react-native-track-player'
import { defaultUrl } from '@/config'
import { getMusicUrl } from '@/core/music'
import { getOfflineTrack } from '@/core/music/offline'
import { initial, isInitialized } from '@/plugins/player'
import { getCurrentTrack, isTempTrack, resolveMediaUrl } from '@/plugins/player/playList'
import { destroy, getPlaybackState, getPosition, removeTracks } from '@/plugins/player/utils'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { cancelFade, fadeInPlayback } from './fade'

const duration = 15
let progress = 0
const listeners = new Set<(fraction: number) => void>()
let active: { controller: AbortController, done: Promise<void> } | undefined

// -1 表示取址或缓冲中，0～1 按实际播放位置计算。
export const subscribeChorusPreviewProgress = (listener: (fraction: number) => void) => {
  listeners.add(listener)
  listener(progress)
  return () => { listeners.delete(listener) }
}

const publish = (value: number) => {
  if (value == progress) return
  progress = value
  listeners.forEach(listener => { listener(value) })
}

const getPreviewUrl = async(song: LX.Music.MusicInfo) => {
  if (song.source != 'local') {
    const offline = await getOfflineTrack(song.id)
    if (offline) return offline.uri
  }
  return getMusicUrl({ musicInfo: song })
}

interface Playback {
  song: LX.Player.PlayMusic | null
  id: string | undefined
  position: number
  playing: boolean
}

const restore = async(saved: Playback, id: string, endId: string) => {
  const [queue, index] = await Promise.all([TrackPlayer.getQueue(), TrackPlayer.getCurrentTrack()])
  const added = queue.map((track, i) => track.id == id || track.id == endId ? i : -1).filter(i => i >= 0)
  if (!saved.id && queue.length == added.length && playerState.playMusicInfo.musicInfo === saved.song) {
    // 空队列执行 reset 会触发 playerEnded，导致“稍后播放”被意外消费。
    await destroy()
    global.lx.playerTrackId = ''
    return
  }
  if (added.includes(index)) {
    await TrackPlayer.pause()
    const replaced = playerState.playMusicInfo.musicInfo !== saved.song
    if (replaced && !saved.id && queue.length == added.length) {
      // 正常切歌已经在复用播放器，留下静音占位，等新曲的 setResource 接管。
      const end = queue.findIndex(track => track.id == endId)
      if (index != end) await TrackPlayer.skip(end)
      await removeTracks(added.filter(i => i != end))
      const placeholder = { ...queue[end], id: 'preview//default' }
      await TrackPlayer.updateMetadataForTrack(0, placeholder)
      global.lx.playerTrackId = placeholder.id
      return
    }
    const original = queue.findIndex(track => replaced ? isTempTrack(track.id as string) : track.id == saved.id)
    if (original < 0) return
    const track = queue[original]
    // 切回启动时的静音占位轨，也要避免被 service 当成自然播完。
    const placeholder = isTempTrack(track.id as string)
    if (placeholder) {
      const temporary = { ...track, id: `${track.id as string}//restorePlay` }
      await TrackPlayer.updateMetadataForTrack(original, temporary)
    }
    try {
      await TrackPlayer.skip(original)
      await TrackPlayer.seekTo(replaced ? 0 : saved.position)
      await removeTracks(added)
    } finally {
      if (placeholder) await TrackPlayer.updateMetadataForTrack(original, track)
    }
    global.lx.playerTrackId = track.id
  } else {
    if (added.length) await removeTracks(added)
    if (queue[index]?.id != saved.id) return
    global.lx.playerTrackId = saved.id ?? ''
  }
  if (playerState.playMusicInfo.musicInfo !== saved.song) return
  if (saved.playing) await fadeInPlayback()
}

const preview = async(song: LX.Music.MusicInfo, controller: AbortController, previous?: Promise<void>) => {
  const { signal } = controller
  const original = playerState.playMusicInfo.musicInfo
  await previous
  if (signal.aborted) return
  const stopped = new Promise<void>(resolve => { signal.addEventListener('abort', () => { resolve() }) })
  const url = await Promise.race([getPreviewUrl(song), stopped])
  if (signal.aborted || original !== playerState.playMusicInfo.musicInfo) return
  if (!url || global.lx.gettingUrlId || global.lx.isPlayedStop || global.lx.playerStatus.isIniting) throw new Error(global.i18n.t('player__error'))
  const { setting } = settingState
  const initialized = isInitialized()
  if (!initialized) {
    await initial({
      volume: setting['player.volume'],
      playRate: setting['player.playbackRate'],
      cacheSize: Number(setting['player.cacheSize']),
      isHandleAudioFocus: setting['player.isHandleAudioFocus'],
      isEnableAudioOffload: setting['player.isEnableAudioOffload'],
    })
  }
  const [track, position, state] = await Promise.all([getCurrentTrack(), getPosition(), getPlaybackState()])
  if (original !== playerState.playMusicInfo.musicInfo) return
  if (signal.aborted) {
    if (!initialized && !track) await destroy()
    return
  }
  const saved: Playback = { song: original, id: track?.id, position, playing: state == State.Playing || state == State.Buffering }
  const seconds = song.interval?.split(':').reduce((total, part) => total * 60 + Number(part), 0)
  const offset = seconds && seconds > 0 ? Math.min(seconds / 3, 35) : 30
  // service 忽略 restorePlay 临时轨的状态。保留尾部静音轨供普通切歌的 skipToNext 使用。
  const id = `preview:${song.id}//default//restorePlay`
  const endId = `end:${id}`
  let timer: number | undefined
  let timeout: number | undefined
  let failure: Error | undefined
  const stop = () => { controller.abort() }
  const onError = (error: Error) => {
    failure = error
    stop()
  }
  const playClip = async() => {
    cancelFade()
    await TrackPlayer.pause()
    if (saved.playing) global.app_event.pause()
    if (signal.aborted) return
    global.lx.playerTrackId = id
    await TrackPlayer.add([
      { id, url: resolveMediaUrl(url), title: song.name, artist: song.singer },
      { id: endId, url: defaultUrl, ...(Platform.OS == 'ios' ? { title: song.name, artist: song.singer } : {}) },
    ])
    const index = (await TrackPlayer.getQueue()).findIndex(item => item.id == id)
    if (signal.aborted || index < 0) return
    await TrackPlayer.skip(index)
    if (signal.aborted) return
    await TrackPlayer.seekTo(offset)
    if (signal.aborted) return
    await TrackPlayer.play()
    const tick = async() => {
      const [current, position, state] = await Promise.all([TrackPlayer.getCurrentTrack(), getPosition(), getPlaybackState()])
      if (signal.aborted) return
      if (state == State.Paused) saved.playing = false
      if (current != index || state == State.Stopped || state == State.Paused || position >= offset + duration) stop()
      else if (state == State.Playing) publish(Math.max(0, (position - offset) / duration))
    }
    timer = BackgroundTimer.setInterval(() => { void tick().catch(onError) }, 100)
    timeout = BackgroundTimer.setTimeout(stop, duration * 1000 / Math.max(1, setting['player.playbackRate']))
    await stopped
  }
  const error = TrackPlayer.addEventListener(Event.PlaybackError, (event: { error?: string, message?: string }) => {
    onError(new Error(Platform.OS == 'ios' ? event.error : event.message))
  })
  global.app_event.on('musicToggled', stop)
  try {
    await playClip()
    if (failure) throw failure
  } finally {
    if (timer != null) BackgroundTimer.clearInterval(timer)
    if (timeout != null) BackgroundTimer.clearTimeout(timeout)
    error.remove()
    global.app_event.off('musicToggled', stop)
    await restore(saved, id, endId)
  }
}

export const startChorusPreview = async(song: LX.Music.MusicInfo): Promise<void> => {
  if (active && !active.controller.signal.aborted) return
  const previous = active?.done
  const controller = new AbortController()
  let finish!: () => void
  const done = new Promise<void>(resolve => { finish = resolve })
  active = { controller, done }
  publish(-1)
  try {
    await preview(song, controller, previous)
  } finally {
    finish()
    if (active?.controller === controller) {
      active = undefined
      publish(0)
    }
  }
}

export const stopChorusPreview = async(): Promise<void> => {
  active?.controller.abort()
  await active?.done
}
