import BackgroundTimer from 'react-native-background-timer'
import { PLAYBACK_SOURCE_ORDER } from '@/config/constant'
import settingState from '@/store/setting/state'
import { isIkunApi } from '@/store/userApi/state'
import { toNewMusicInfo } from '@/utils'
import { getMusicUrl } from '@/utils/data'
import { findMusic } from '@/utils/musicSdk'
import { getPlayQuality, getTrackQualities, handleGetOnlineMusicUrl } from './utils'

type Song = LX.Music.MusicInfoOnline
type Platform = typeof PLAYBACK_SOURCE_ORDER[number]
const SOURCE_TIMEOUT = 6000

export const usesIkun = () => isIkunApi(settingState.setting['common.apiSource'])

// Keep the playlist entry intact. Share resolved & in-flight cross-platform matches
// across failover, preloading and quality changes so failover never repeats lookups.
const matches = new WeakMap<Song, Map<Platform, Song>>()
const inflight = new WeakMap<Song, Map<Platform, Promise<Song | null>>>()

const matchTrack = async(song: Song, source: Platform): Promise<Song | null> => {
  if (source == song.source) return song
  const cached = matches.get(song)?.get(source)
  if (cached) return cached
  const pending = inflight.get(song)?.get(source)
  if (pending) return pending

  const task = findMusic({
    name: song.name, singer: song.singer, albumName: song.meta.albumName, interval: song.interval, source: song.source,
  }, source).then(([match]) => {
    if (!match) return null
    const track = toNewMusicInfo(match) as Song
    if (!matches.has(song)) matches.set(song, new Map())
    matches.get(song)!.set(source, track)
    return track
  }).catch(() => null).finally(() => {
    inflight.get(song)?.delete(source)
  })

  if (!inflight.has(song)) inflight.set(song, new Map())
  inflight.get(song)!.set(source, task)
  return task
}

const prewarmFallbackMatches = (song: Song) => {
  for (const source of PLAYBACK_SOURCE_ORDER) {
    if (source == song.source || !global.lx.qualityList[source]?.length) continue
    void matchTrack(song, source)
  }
}

export const getPreferredTrack = async(song: Song) => matchTrack(song, PLAYBACK_SOURCE_ORDER[0])

export interface IkunStream {
  track: Song
  quality: LX.Quality
  url: string
}

// Each play or deliberate quality change gets one pass through the platforms.
export class IkunQueue {
  readonly apiId = settingState.setting['common.apiSource']
  private index = 0
  private cancelled = false
  private prewarmed = false
  private cancelAttempt?: () => void
  private stallTimer: number | null = null
  private deadline = 0
  stream: IkunStream | null = null
  shouldPlay = true
  time = 0

  constructor(readonly song: Song, readonly quality?: LX.Quality, private readonly purpose: 'play' | 'download' = 'play') {}

  get current() {
    return !this.cancelled && this.apiId == settingState.setting['common.apiSource'] && (this.purpose == 'download' || !global.lx.isPlayedStop)
  }

  cancel() {
    this.cancelled = true
    this.cancelAttempt?.()
    this.clearTimer()
  }

  clearTimer() {
    if (this.stallTimer != null) BackgroundTimer.clearTimeout(this.stallTimer)
    this.stallTimer = null
  }

  watch(onTimeout: () => void, startup = false) {
    if (this.stallTimer != null || !this.stream || !this.shouldPlay) return
    const delay = startup ? Math.max(0, this.deadline - Date.now()) : SOURCE_TIMEOUT
    this.stallTimer = BackgroundTimer.setTimeout(onTimeout, delay)
  }

  private async resolve(source: Platform, attempt: number): Promise<IkunStream | null> {
    if (!await global.lx.apiInitPromise[0] || !this.current || !global.lx.qualityList[source]?.length) return null
    const track = await matchTrack(this.song, source)
    if (!track || !this.current || this.index != attempt) return null
    const quality = this.quality ?? getPlayQuality(settingState.setting['player.playQuality'], track)
    if (!getTrackQualities(track, global.lx.qualityList, []).some(type => type == quality)) return null
    if (!this.quality) {
      const url = await getMusicUrl(track, quality)
      if (url) return { track, quality, url }
    }
    if (!this.current || this.index != attempt) return null
    const stream = await handleGetOnlineMusicUrl({
      musicInfo: track, quality, isRefresh: true, allowToggleSource: false, onToggleSource() {},
    })
    if (!stream.url || stream.quality != quality) return null
    return { track, quality, url: stream.url }
  }

  async next(onTry?: (source: Platform) => void): Promise<IkunStream | null> {
    this.stream = null
    if (!this.prewarmed) {
      this.prewarmed = true
      prewarmFallbackMatches(this.song)
    }
    while (this.current && this.index < PLAYBACK_SOURCE_ORDER.length) {
      const source = PLAYBACK_SOURCE_ORDER[this.index++]
      onTry?.(source)
      this.deadline = Date.now() + SOURCE_TIMEOUT
      const expired = new Promise<null>(resolve => { this.cancelAttempt = () => { resolve(null) } })
      const timer = BackgroundTimer.setTimeout(this.cancelAttempt!, SOURCE_TIMEOUT)
      try {
        this.stream = await Promise.race([this.resolve(source, this.index), expired])
        if (this.stream && this.current) return this.stream
      } catch {
        // A failed catalog lookup or a rejected script request only rules out this platform.
        console.warn('iKun platform unavailable', source)
      } finally {
        BackgroundTimer.clearTimeout(timer)
        this.cancelAttempt = undefined
      }
    }
    return null
  }
}
