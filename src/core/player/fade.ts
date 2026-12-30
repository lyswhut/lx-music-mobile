import BackgroundTimer from 'react-native-background-timer'
import { setPlay, setVolume } from '@/plugins/player'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'

interface Fade {
  volume: number
  playing?: boolean
  interrupt?: () => void
}

let active: Fade | undefined

// TrackPlayer reports the old state until the transport command reaches Android.
export const getPlaybackIntent = () => active?.playing ?? playerState.isPlay

const beginFade = (playing?: boolean): Fade => {
  active?.interrupt?.()
  const volume = active?.volume ?? (playing ? 0 : settingState.setting['player.volume'])
  active = { volume, playing }
  return active
}

const finishFade = async(fade: Fade) => {
  if (active !== fade) return
  active = undefined
  fade.interrupt?.()
  const target = settingState.setting['player.volume']
  if (fade.volume != target) await setVolume(target)
}

export const cancelFade = () => {
  if (active) void finishFade(active)
}

const ramp = async(fade: Fade, target: number, durationMs: number) => {
  const from = fade.volume
  const start = performance.now()
  const step = Math.max(16, Math.round(durationMs / 150))
  while (fade.volume != target) {
    if (active !== fade) return
    const remaining = durationMs - (performance.now() - start)
    if (remaining > 0) {
      await new Promise<void>(resolve => {
        const timer = BackgroundTimer.setTimeout(resolve, Math.min(step, Math.ceil(remaining)))
        fade.interrupt = () => {
          BackgroundTimer.clearTimeout(timer)
          resolve()
        }
      })
      if (active !== fade) return
    }
    const progress = durationMs > 0 ? Math.min(1, (performance.now() - start) / durationMs) : 1
    fade.volume = progress == 1 ? target : from + (target - from) * (1 - Math.cos(Math.PI * progress)) / 2
    await setVolume(fade.volume)
  }
}

export const fadeToVolume = async(target: number, durationMs: number): Promise<void> => {
  await ramp(beginFade(), target, durationMs)
}

// A timer may be changed or cancelled while a manual play/pause is in flight.
export const updateTimeoutFade = (remainingMs?: number) => {
  if (active?.playing != null) return
  if (remainingMs == null || !settingState.setting['player.isEnableAudioFade'] || !playerState.isPlay) {
    cancelFade()
  } else if (!active) {
    void fadeToVolume(0, remainingMs)
  }
}

export const fadeOutThen = async(action: () => void | Promise<void>, durationMs = 180) => {
  if (!settingState.setting['player.isEnableAudioFade'] || !getPlaybackIntent()) {
    cancelFade()
    return action()
  }
  const fade = beginFade(false)
  try {
    await ramp(fade, 0, durationMs)
    if (active === fade) await action()
  } finally {
    await finishFade(fade)
  }
}

export const fadeInPlayback = async(durationMs = 220) => {
  if (!settingState.setting['player.isEnableAudioFade'] || getPlaybackIntent()) {
    cancelFade()
    return setPlay()
  }
  const fade = beginFade(true)
  try {
    await setVolume(fade.volume)
    if (active !== fade) return
    await setPlay()
    await ramp(fade, settingState.setting['player.volume'], durationMs)
  } finally {
    await finishFade(fade)
  }
}
