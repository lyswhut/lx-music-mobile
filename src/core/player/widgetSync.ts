import Lyric from 'lrc-file-parser'
import { LIST_IDS } from '@/config/constant'
import { onLyricLinePlay } from '@/core/desktopLyric'
import { getListMusics } from '@/core/list'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { coverUrl } from '@/utils/cover'
import { consumePendingAction, isWidgetAvailable, type MusicWidgetState, onWidgetAction, updateMusicWidget, type WidgetAction } from '@/utils/nativeModules/widget'
import { throttleBackgroundTimer } from '@/utils/tools'
import { collectMusic, playNext, playPrev, togglePlay, uncollectMusic } from './player'

let initialized = false

export const initWidgetSync = () => {
  if (initialized || !isWidgetAvailable) return
  initialized = true
  void getListMusics(LIST_IDS.LOVE).then(startWidgetSync)
}

const startWidgetSync = async(songs: LX.Music.MusicInfo[]) => {
  let favorites = new Set(songs.map(song => song.id))
  const isFavorite = () => {
    const track = playerState.playMusicInfo.musicInfo
    return track != null && favorites.has('progress' in track ? track.metadata.musicInfo.id : track.id)
  }
  const handleAction = (action: WidgetAction) => {
    switch (action) {
      case 'prev':
        void playPrev()
        break
      case 'playPause':
        togglePlay()
        break
      case 'next':
        void playNext()
        break
      case 'favorite':
        if (isFavorite()) uncollectMusic()
        else collectMusic()
        break
    }
  }

  let lyric = ''
  let last: MusicWidgetState | undefined
  const sync = () => {
    const { name, singer, pic } = playerState.musicInfo
    const next = {
      title: name,
      singer,
      lyric,
      picUrl: coverUrl(pic, 220) ?? '',
      isPlay: playerState.isPlay,
      isFavorite: isFavorite(),
    }
    const previous = last
    const keys = Object.keys(next) as Array<keyof MusicWidgetState>
    if (previous && keys.every(key => previous[key] === next[key])) return
    last = next
    updateMusicWidget(next)
  }

  // Native line events require Bluetooth lyrics. Otherwise use the player's
  // background progress clock and the same parser, without starting a second timer.
  let offset = 0
  const parser = new Lyric({ onSetLyric: (_, value) => { offset = value } })
  let line = -1
  const currentLine = () => {
    const time = playerState.progress.nowPlayTime * 1000 + offset
    const { lines } = parser
    while (line >= 0 && lines[line].time > time) line--
    while (line + 1 < lines.length && lines[line + 1].time <= time) line++
    return lines[line]?.text ?? ''
  }
  const syncTrack = () => {
    const lrc = playerState.musicInfo.lrc ?? ''
    if (parser.lyric != lrc) {
      parser.setLyric(lrc)
      line = -1
      lyric = currentLine()
    }
    sync()
  }
  const syncLyric = throttleBackgroundTimer(sync, 350)
  const setLine = (text: string) => {
    if (text == lyric) return
    lyric = text
    syncLyric()
  }

  global.state_event.on('playMusicInfoChanged', syncTrack)
  global.state_event.on('playerMusicInfoChanged', syncTrack)
  global.state_event.on('playStateChanged', sync)
  global.app_event.on('myListMusicUpdate', async ids => {
    if (!ids.includes(LIST_IDS.LOVE)) return
    const list = await getListMusics(LIST_IDS.LOVE)
    favorites = new Set(list.map(song => song.id))
    sync()
  })
  onLyricLinePlay(({ text }) => { setLine(text) })
  global.state_event.on('playProgressChanged', () => {
    if (!settingState.setting['player.isShowBluetoothLyric']) setLine(currentLine())
  })
  syncTrack()
  // Subscribe before draining the cold-start command so a new tap cannot fall between them.
  onWidgetAction(handleAction)
  const pending = await consumePendingAction()
  if (pending) handleAction(pending)
}
