import { useEffect, useState } from 'react'
import BackgroundTimer from 'react-native-background-timer'
import { exitApp } from '@/core/common'
import { getDuration, getPosition, setPause } from '@/plugins/player'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { fadeOutThen, updateTimeoutFade } from './fade'

type Hook = (time: number, isPlayedStop: boolean) => void

const FADE_MS = 10_000
let fadeTimer: number | null = null
let fadeVersion = 0
// The playback service exits the app when lx.isPlayedStop is set. A one-song
// sleep timer only pauses playback, so it must not set that flag.
let stopAfterCurrent = false
export const isStoppingAfterCurrentTrack = () => stopAfterCurrent
const waitingForEnd = () => stopAfterCurrent || global.lx.isPlayedStop

const clearExitFade = () => {
  fadeVersion++
  if (fadeTimer != null) BackgroundTimer.clearTimeout(fadeTimer)
  fadeTimer = null
  updateTimeoutFade()
}

// Screen-off playback stops publishing progress. Use the native position when
// the timer expires, and reschedule if the listener seeks during the last song.
const fadeAtTrackEnd = async(position?: number) => {
  clearExitFade()
  if (!settingState.setting['player.isEnableAudioFade'] || !playerState.isPlay) return
  const version = fadeVersion
  const [duration, now] = await Promise.all([getDuration(), position ?? getPosition()])
  if (version != fadeVersion || !waitingForEnd() || duration <= now) return
  const remaining = (duration - now) * 1000 / settingState.setting['player.playbackRate']
  if (remaining <= FADE_MS) updateTimeoutFade(remaining)
  else fadeTimer = BackgroundTimer.setTimeout(() => { void fadeAtTrackEnd() }, remaining - FADE_MS)
}

const handleConfigUpdated: typeof global.state_event.configUpdated = keys => {
  if (keys.includes('player.isEnableAudioFade') || keys.includes('player.playbackRate')) void fadeAtTrackEnd()
}

const timeoutTools = {
  bgTimeout: null as number | null,
  timeout: null as ReturnType<typeof setInterval> | null,
  startTime: 0,
  time: -1,
  timeHooks: [] as Hook[],
  async exit() {
    global.lx.isPlayedStop = settingState.setting['player.timeoutExitPlayed'] && playerState.isPlay
    this.clearTimeout()
    this.callHooks()
    if (global.lx.isPlayedStop) {
      global.app_event.on('setProgress', fadeAtTrackEnd)
      global.state_event.on('configUpdated', handleConfigUpdated)
      await fadeAtTrackEnd()
      return
    }
    try {
      if (settingState.setting['player.isEnableAudioFade'] && playerState.isPlay) await fadeOutThen(setPause, 0)
    } finally {
      exitApp('Timeout Exit')
    }
  },
  updateFade() {
    const remaining = this.time * 1000 - (performance.now() - this.startTime)
    if (remaining > FADE_MS) return
    updateTimeoutFade(settingState.setting['player.timeoutExitPlayed'] ? undefined : Math.max(0, remaining))
  },
  getTime() {
    return Math.max(this.time - Math.round((performance.now() - this.startTime) / 1000), -1)
  },
  callHooks() {
    const time = this.getTime()
    for (const hook of this.timeHooks) {
      hook(time, waitingForEnd())
    }
  },
  clearTimeout() {
    if (this.bgTimeout == null) return
    BackgroundTimer.clearTimeout(this.bgTimeout)
    clearInterval(this.timeout!)
    this.bgTimeout = null
    this.timeout = null
    this.time = -1
  },
  start(time: number) {
    resetTimeoutExit()
    this.time = time
    this.startTime = performance.now()
    this.bgTimeout = BackgroundTimer.setTimeout(() => { void this.exit() }, time * 1000)
    fadeTimer = BackgroundTimer.setTimeout(() => {
      fadeTimer = null
      this.updateFade()
    }, Math.max(0, time * 1000 - FADE_MS))
    this.timeout = setInterval(() => {
      this.updateFade()
      this.callHooks()
    }, 1000)
    this.callHooks()
  },
  addTimeHook(hook: Hook) {
    this.timeHooks.push(hook)
    hook(this.getTime(), waitingForEnd())
  },
  removeTimeHook(hook: Hook) {
    this.timeHooks.splice(this.timeHooks.indexOf(hook), 1)
  },
}


const resetTimeoutExit = () => {
  timeoutTools.clearTimeout()
  global.app_event.off('setProgress', fadeAtTrackEnd)
  global.app_event.off('play', fadeAtTrackEnd)
  global.app_event.off('pause', clearExitFade)
  global.state_event.off('configUpdated', handleConfigUpdated)
  clearExitFade()
  global.lx.isPlayedStop = false
  stopAfterCurrent = false
}

export const startTimeoutExit = (time: number) => {
  timeoutTools.start(time)
}

export const startStopAfterCurrentTrack = () => {
  resetTimeoutExit()
  stopAfterCurrent = true
  global.app_event.on('setProgress', fadeAtTrackEnd)
  global.app_event.on('play', fadeAtTrackEnd)
  global.app_event.on('pause', clearExitFade)
  global.state_event.on('configUpdated', handleConfigUpdated)
  void fadeAtTrackEnd()
  timeoutTools.callHooks()
}

export const getTimeoutExitTime = () => {
  return timeoutTools.time
}

export const useTimeoutExitTimeInfo = () => {
  const [info, setInfo] = useState({ time: 0, isPlayedStop: false })
  useEffect(() => {
    const hook: Hook = (time, isPlayedStop) => {
      setInfo({ time, isPlayedStop })
    }
    timeoutTools.addTimeHook(hook)
    return () => { timeoutTools.removeTimeHook(hook) }
  }, [setInfo])

  return info
}

export const onTimeUpdate = (handler: Hook) => {
  timeoutTools.addTimeHook(handler)

  return () => {
    timeoutTools.removeTimeHook(handler)
  }
}


export const cancelTimeoutExit = () => {
  resetTimeoutExit()
  timeoutTools.callHooks()
}

export const stopTimeoutExit = cancelTimeoutExit
