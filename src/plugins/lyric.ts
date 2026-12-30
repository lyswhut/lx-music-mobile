import { useEffect, useState } from 'react'
import Lyric, { type Line as LrcLine } from 'lrc-file-parser'
import { subscribeLyricOffset } from '@/core/lyricOffset'
import { pushStatusBarLyricLine } from '@/core/player/systemSync'
import playerState from '@/store/player/state'

interface Word { text: string, start: number, end: number }
export interface Line extends LrcLine { words?: Word[] }
type PlayHook = (line: number, text: string) => void
type SetLyricHook = (lines: Line[]) => void

const toMs = (timestamp: string) => Math.round(timestamp.split(':').reduce((total, unit) => total * 60 + Number(unit), 0) * 1000)
const normalizeLines = (text: string) => text
  .replace(/^[ \t]*\[(\d+),\d+\]/gm, (_, value: string) => {
    const ms = Number(value)
    return '[' + Math.floor(ms / 60000) + ':' + ((ms % 60000) / 1000).toFixed(3) + ']'
  })
  .replace(/^<(\d+:\d+\.\d{1,3})>/gm, '[$1]<$1>')

// YRC and LX put the timestamp before the word, QRC puts it after.
// Enhanced LRC uses the next timestamp as the end of the preceding word.
const parseWords = (text: string, time: number) => {
  const parts = text.split(/(\(\d+,\d+(?:,\d+)?\)|<-?\d+,\d+>|<\d+:\d+\.\d{1,3}>)/)
  if (parts.length == 1) return
  const words: Word[] = []
  const suffix = /^\(\d+,\d+\)$/.test(parts[1])
  if (!suffix && parts[0]) words.push({ text: parts[0], start: time, end: time + 500 })
  for (let i = 1; i < parts.length; i += 2) {
    const tag = parts[i]
    const value = tag.slice(1, -1)
    const word = parts[suffix ? i - 1 : i + 1]
    if (value.includes(':')) {
      const start = toMs(value)
      const previous = words[words.length - 1]
      if (previous) previous.end = start
      if (word) words.push({ text: word, start, end: start + 500 })
    } else if (word) {
      const [ms, duration] = value.split(',').map(Number)
      const start = tag[0] == '<' ? time + ms : ms
      words.push({ text: word, start, end: start + duration })
    }
  }
  if (!words.length) return
  if (suffix) words[words.length - 1].text += parts[parts.length - 1]
  return words
}

// The SDK supplies plain LRC and a separate LX track with relative word times.
const wordTrack = (text: string) => {
  const byTime = new Map<number, Word[]>()
  for (const line of normalizeLines(text).split(/\r\n?|\n/)) {
    const match = /^\[([\d:.]+)\](.+)$/.exec(line.trim())
    if (!match) continue
    const time = toMs(match[1])
    const words = parseWords(match[2], time)
    if (words) byTime.set(time, words)
  }
  return byTime
}

export interface LyricClock { position: number, startedAt: number, playing: boolean, rate: number, offset: number }
const positionAt = (clock: LyricClock) => clock.position + (clock.playing ? (performance.now() - clock.startedAt) * clock.rate : 0)
export const getLyricTime = (clock: LyricClock) => positionAt(clock) + clock.offset

const lrcTools = {
  isInited: false,
  lrc: null as Lyric | null,
  currentLineData: { line: 0, text: '' },
  currentLines: [] as Line[],
  words: new Map<number, Word[]>(),
  playHooks: [] as PlayHook[],
  setLyricHooks: [] as SetLyricHook[],
  clock: { position: 0, startedAt: 0, playing: false, rate: 1, offset: 0 },
  fileOffset: 0,
  offset: 0,
  unsubscribe: undefined as (() => void) | undefined,
  isShowTranslation: false,
  isShowRoma: false,
  lyricText: '',
  translationText: '' as string | null | undefined,
  romaText: '' as string | null | undefined,
  init() {
    if (this.isInited) return
    this.isInited = true
    const options = {
      onPlay: this.onPlay.bind(this),
      onSetLyric: this.onSetLyric.bind(this),
    }
    this.lrc = new Lyric(options)
    global.app_event.on('setProgress', time => { this.sync(time * 1000, this.clock.playing) })
  },
  sync(position: number, playing: boolean) {
    this.clock = { position, playing, startedAt: performance.now(), rate: this.clock.rate, offset: this.fileOffset + this.offset }
    // The parser adds the file's [offset:] tag itself.
    this.lrc!.play(position + this.offset)
    if (!playing) this.lrc!.pause()
  },
  onPlay(line: number, text: string) {
    this.currentLineData = { line, text }
    pushStatusBarLyricLine(text)
    for (const hook of this.playHooks) hook(line, text)
  },
  onSetLyric(lines: Line[], fileOffset: number) {
    this.fileOffset = fileOffset
    for (const line of lines) {
      const inline = parseWords(line.text, line.time)
      const words = inline ?? this.words.get(line.time)
      if (!words) continue
      const text = words.map(word => word.text).join('').trim()
      if (inline) line.text = text
      if (line.text == text) line.words = words
    }
    this.currentLines = lines
    this.currentLineData = { line: 0, text: '' }
    for (const hook of this.playHooks) hook(-1, '')
    for (const hook of this.setLyricHooks) hook(lines)
  },
  addPlayHook(hook: PlayHook) {
    this.playHooks.push(hook)
    hook(this.currentLineData.line, this.currentLineData.text)
  },
  removePlayHook(hook: PlayHook) {
    this.playHooks.splice(this.playHooks.indexOf(hook), 1)
  },
  addSetLyricHook(hook: SetLyricHook) {
    this.setLyricHooks.push(hook)
    hook(this.currentLines)
  },
  removeSetLyricHook(hook: SetLyricHook) {
    this.setLyricHooks.splice(this.setLyricHooks.indexOf(hook), 1)
  },
  setLyric() {
    const extendedLyrics = [] as string[]
    if (this.isShowTranslation && this.translationText) extendedLyrics.push(this.translationText)
    if (this.isShowRoma && this.romaText) extendedLyrics.push(this.romaText)
    this.lrc!.setLyric(this.lyricText, extendedLyrics)
    if (this.lyricText) this.sync(positionAt(this.clock), this.clock.playing)
  },
}


export const init = async() => {
  lrcTools.init()
}

export const setLyric = (lyric: string, translation?: string, romalrc?: string) => {
  lrcTools.unsubscribe?.()
  lrcTools.offset = 0
  const { id, lxlrc } = playerState.musicInfo
  lrcTools.clock = { ...lrcTools.clock, position: playerState.progress.nowPlayTime * 1000, playing: false, offset: 0 }
  lrcTools.words = wordTrack(lyric && lxlrc ? lxlrc : '')
  lrcTools.lyricText = normalizeLines(lyric)
  lrcTools.translationText = translation
  lrcTools.romaText = romalrc
  lrcTools.setLyric()
  if (id && lyric) {
    lrcTools.unsubscribe = subscribeLyricOffset(id, offset => {
      if (lrcTools.offset == offset) return
      lrcTools.offset = offset
      lrcTools.sync(positionAt(lrcTools.clock), lrcTools.clock.playing)
    })
  }
}
export const setPlaybackRate = (playbackRate: number) => {
  const position = positionAt(lrcTools.clock)
  lrcTools.clock = { ...lrcTools.clock, position, startedAt: performance.now(), rate: playbackRate }
  lrcTools.lrc!.setPlaybackRate(playbackRate)
}
export const toggleTranslation = (isShow: boolean) => {
  lrcTools.isShowTranslation = isShow
  if (!lrcTools.lyricText) return
  lrcTools.setLyric()
}
export const toggleRoma = (isShow: boolean) => {
  lrcTools.isShowRoma = isShow
  if (!lrcTools.lyricText) return
  lrcTools.setLyric()
}
export const play = (time: number) => {
  lrcTools.sync(time, true)
}
export const pause = () => {
  lrcTools.sync(positionAt(lrcTools.clock), false)
}

// on lyric play hook
export const useLrcPlay = (autoUpdate = true) => {
  const [lrcInfo, setLrcInfo] = useState(lrcTools.currentLineData)
  useEffect(() => {
    if (!autoUpdate) return
    const setLrcCallback: SetLyricHook = () => {
      setLrcInfo({ line: 0, text: '' })
    }
    const playCallback: PlayHook = (line, text) => {
      setLrcInfo({ line, text })
    }
    lrcTools.addSetLyricHook(setLrcCallback)
    lrcTools.addPlayHook(playCallback)
    setLrcInfo(lrcTools.currentLineData)
    return () => {
      lrcTools.removeSetLyricHook(setLrcCallback)
      lrcTools.removePlayHook(playCallback)
    }
  }, [autoUpdate])

  return { ...lrcInfo, clock: lrcTools.clock }
}

// on lyric set hook
export const useLrcSet = () => {
  const [lines, setLines] = useState(lrcTools.currentLines)
  useEffect(() => {
    const callback = (lines: Line[]) => {
      setLines(lines)
    }
    lrcTools.addSetLyricHook(callback)
    return () => { lrcTools.removeSetLyricHook(callback) }
  }, [])

  return lines
}

