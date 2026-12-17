import BackgroundTimer from 'react-native-background-timer'
import { Navigation } from 'react-native-navigation'
import { LIST_IDS } from '@/config/constant'
import { setNavActiveId, updateSetting } from '@/core/common'
import { getListMusics, setTempList } from '@/core/list'
import { getData } from '@/plugins/storage'
import commonState from '@/store/common/state'
import listState from '@/store/list/state'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { getRandom } from '@/utils/common'
import { coverUrl } from '@/utils/cover'
import { getListMusicSync } from '@/utils/listManage'
import * as lyric from '@/utils/nativeModules/statusBarLyric'
import {
  getPendingShortcut, isSystemEntryAvailable, onSystemAction, syncAutoCatalog,
  type SystemAction, updateNotificationActions, updateTileState,
} from '@/utils/nativeModules/systemEntry'
import { toast } from '@/utils/tools'
import { collectMusic, pause, play, playList, playNext, playPrev, stop, togglePlay, uncollectMusic } from './player'

type Track = LX.Music.MusicInfo
interface DailyMix {
  day: string
  tracks: Track[]
}

interface AutoItem {
  mediaId: string
  title: string
  subtitle: string
  iconUri?: string
  browsable?: boolean
}

const recentKey = 'home.recent.tracks'
const playlistParent = (id: string) => 'playlist:' + encodeURIComponent(id)

// These two collections belong to the home screen and are persisted outside the list store.
const checkTracks = (tracks: Track[]) => {
  if (!Array.isArray(tracks) || !tracks.every(song => song?.id && song.name && song.meta?.songId != null)) {
    throw new Error('Invalid home collection')
  }
  return tracks
}

const readRecent = async() => checkTracks(await getData<Track[]>(recentKey) ?? [])
const readDaily = async() => {
  const mix = await getData<DailyMix>('home.daily.mix')
  if (mix) {
    if (typeof mix.day != 'string') throw new Error('Invalid daily mix date')
    checkTracks(mix.tracks)
  }
  return mix
}

const autoTracks = (parent: string, tracks: Track[]): AutoItem[] => tracks.map(song => {
  const uri = coverUrl(song.meta.picUrl, 220)
  return {
    mediaId: parent + '/' + song.id,
    title: song.name,
    subtitle: song.singer,
    iconUri: uri && uri.length <= 2048 && /^(https?|content):\/\//.test(uri) ? uri : undefined,
  }
})

export const syncAutoLibrarySnapshot = async(): Promise<void> => {
  if (!isSystemEntryAvailable) return
  const [favorites, daily, recent] = await Promise.all([
    getListMusics(LIST_IDS.LOVE), readDaily(), readRecent(),
  ])
  const catalog: Record<string, AutoItem[]> = {
    favorites: autoTracks('favorites', favorites),
    daily: autoTracks('daily', daily?.tracks ?? []),
    recent: autoTracks('recent', recent),
    playlists: [],
  }
  for (const { id, name } of listState.userList) {
    const parent = playlistParent(id)
    const tracks = autoTracks(parent, await getListMusics(id))
    catalog[parent] = tracks
    catalog.playlists.push({
      mediaId: parent,
      title: name,
      subtitle: global.i18n.t('library_count', { n: tracks.length }),
      iconUri: tracks[0]?.iconUri,
      browsable: true,
    })
  }
  syncAutoCatalog(JSON.stringify(catalog))
}

let snapshotTimer: number | undefined

export const scheduleAutoLibrarySnapshot = () => {
  if (!isSystemEntryAvailable) return
  if (snapshotTimer != null) BackgroundTimer.clearTimeout(snapshotTimer)
  snapshotTimer = BackgroundTimer.setTimeout(() => {
    snapshotTimer = undefined
    void syncAutoLibrarySnapshot().catch(error => { console.warn('Keeping previous Android Auto catalog', error) })
  }, 3000)
}

const playCollection = async(origin: string, tracks: Track[], index: number) => {
  await setTempList(origin, [...tracks])
  await playList(LIST_IDS.TEMP, index)
}

// The home screen owns daily ranking. A cold launch may precede its first write.
let finishDaily: ((mix: DailyMix | null) => void) | undefined
export const onDailyMixSaved = (mix: DailyMix) => {
  scheduleAutoLibrarySnapshot()
  finishDaily?.(mix)
}

const playDaily = async() => {
  const date = new Date()
  const today = [date.getFullYear(), date.getMonth() + 1, date.getDate()].join('-')
  const cached = await readDaily()
  let mix = cached
  if (cached?.day != today) {
    mix = await new Promise<DailyMix | null>(resolve => {
      const timer = setTimeout(() => {
        finishDaily = undefined
        toast(global.i18n.t('daily_empty'))
        resolve(null)
      }, 10000)
      finishDaily = next => {
        if (next && next.day != today) return
        clearTimeout(timer)
        finishDaily = undefined
        resolve(next)
      }
    })
  }
  if (mix?.tracks.length && commonState.navActiveId == 'nav_today') {
    await playCollection('daily__' + mix.day, mix.tracks, 0)
  }
}

const playAutoItem = async(mediaId: string) => {
  // Only split the parent prefix. A local track ID can itself contain slashes.
  const slash = mediaId.indexOf('/')
  const parent = slash == -1 ? mediaId : mediaId.slice(0, slash)
  const id = mediaId.slice(slash + 1)
  const indexOf = (tracks: Track[]) => slash == -1 ? 0 : tracks.findIndex(track => track.id == id)
  if (parent == 'daily' || parent == 'recent') {
    const mix = parent == 'daily' ? await readDaily() : null
    const tracks = parent == 'recent' ? await readRecent() : mix?.tracks
    if (!tracks) return
    const index = indexOf(tracks)
    if (tracks[index]) await playCollection(mix ? 'daily__' + mix.day : recentKey, tracks, index)
    return
  }
  const listId = parent == 'favorites' ? LIST_IDS.LOVE : listState.userList.find(list => playlistParent(list.id) == parent)?.id
  if (!listId) return
  const tracks = await getListMusics(listId)
  const index = indexOf(tracks)
  if (tracks[index]) await playList(listId, index)
}

const showTab = async(tab: 'nav_today' | 'nav_search') => {
  const { home, playDetail, comment, songlistDetail } = commonState.componentIds
  if (playDetail) await Navigation.dismissModal(playDetail)
  if (home && (comment ?? songlistDetail)) await Navigation.popToRoot(home)
  setNavActiveId(tab)
}

const favorite = () => {
  const track = playerState.playMusicInfo.musicInfo
  if (!track) return false
  const id = 'progress' in track ? track.metadata.musicInfo.id : track.id
  return getListMusicSync(LIST_IDS.LOVE).some(song => song.id == id)
}

const handleAction = async(action: SystemAction) => {
  finishDaily?.(null)
  switch (action) {
    case 'resume':
    case 'play':
      if (playerState.playMusicInfo.musicInfo) play()
      else await playAutoItem('recent')
      break
    case 'daily':
      await showTab('nav_today')
      await playDaily()
      break
    case 'shuffle_love': {
      const tracks = await getListMusics(LIST_IDS.LOVE)
      if (!tracks.length) break
      updateSetting({ 'player.togglePlayMethod': 'random' })
      await playList(LIST_IDS.LOVE, getRandom(0, tracks.length))
      break
    }
    case 'search':
      await showTab('nav_search')
      break
    case 'sleep_timer':
      global.app_event.systemShortcutAction('sleep_timer')
      break
    case 'toggle_favorite':
      await getListMusics(LIST_IDS.LOVE)
      if (favorite()) uncollectMusic()
      else collectMusic()
      break
    case 'cycle_mode': {
      const mode = settingState.setting['player.togglePlayMethod']
      updateSetting({ 'player.togglePlayMethod': mode == 'listLoop' ? 'random' : mode == 'random' ? 'singleLoop' : 'listLoop' })
      break
    }
    case 'close_player':
      await pause()
      await stop()
      break
    case 'tile_play_pause':
      if (playerState.playMusicInfo.musicInfo) togglePlay()
      else await playAutoItem('recent')
      break
    case 'pause':
      await pause()
      break
    case 'next':
      await playNext()
      break
    case 'previous':
      await playPrev()
      break
    default:
      if (action.startsWith('auto_play:')) await playAutoItem(action.slice('auto_play:'.length))
  }
}

export const pushStatusBarLyricLine = (line: string): void => {
  if (settingState.setting['lyric.displayMode'] != 'statusbar') return
  if (!line.trim()) {
    lyric.clearLyric()
    return
  }
  const { musicInfo, progress } = playerState
  lyric.sendLyric(line, musicInfo.name, musicInfo.singer, progress.maxPlayTime * 1000, progress.nowPlayTime * 1000)
}

let dispose: (() => void) | undefined

export const initSystemSync = (): () => void => {
  if (dispose) return dispose
  let disposed = false
  let last: { playing: boolean, title: string, artist: string, favorite: boolean, mode: string } | undefined
  const syncPlayback = () => {
    const { name: title, singer: artist } = playerState.musicInfo
    const playing = playerState.isPlay
    const mode = settingState.setting['player.togglePlayMethod']
    const isFavorite = favorite()
    const previous = last
    const changed = !previous || previous.playing != playing || previous.title != title || previous.artist != artist
    if (changed) updateTileState(playing, title, artist)
    if (changed || previous.favorite != isFavorite || previous.mode != mode) updateNotificationActions(isFavorite, mode)
    last = { playing, title, artist, favorite: isFavorite, mode }
  }
  const onListUpdate = (ids: string[]) => {
    if (ids.includes(LIST_IDS.LOVE)) syncPlayback()
    scheduleAutoLibrarySnapshot()
  }
  const syncLyricMode = () => { lyric.setEnabled(settingState.setting['lyric.displayMode'] == 'statusbar') }
  const onTrackEnd = () => {
    finishDaily?.(null)
    pushStatusBarLyricLine('')
  }
  const onConfig = (keys: Array<keyof LX.AppSetting>) => {
    if (keys.includes('lyric.displayMode')) syncLyricMode()
    if (keys.includes('player.togglePlayMethod')) syncPlayback()
  }
  const onAction = (action: SystemAction) => {
    void handleAction(action).catch(error => {
      console.warn('System playback action failed', action, error)
      toast(global.i18n.t('load_failed'))
    })
  }
  const unsubscribe = onSystemAction(onAction)
  global.state_event.on('configUpdated', onConfig)
  global.state_event.on('playStateChanged', syncPlayback)
  global.state_event.on('playMusicInfoChanged', syncPlayback)
  global.state_event.on('playerMusicInfoChanged', syncPlayback)
  global.state_event.on('mylistUpdated', scheduleAutoLibrarySnapshot)
  global.app_event.on('myListMusicUpdate', onListUpdate)
  global.app_event.on('playerPlaying', scheduleAutoLibrarySnapshot)
  global.app_event.on('musicToggled', onTrackEnd)
  global.app_event.on('stop', onTrackEnd)
  syncLyricMode()
  if (isSystemEntryAvailable) {
    void getListMusics(LIST_IDS.LOVE).then(() => { if (!disposed) syncPlayback() })
    scheduleAutoLibrarySnapshot()
    void getPendingShortcut().then(action => { if (!disposed && action) onAction(action) })
  }
  dispose = () => {
    disposed = true
    unsubscribe()
    global.state_event.off('configUpdated', onConfig)
    global.state_event.off('playStateChanged', syncPlayback)
    global.state_event.off('playMusicInfoChanged', syncPlayback)
    global.state_event.off('playerMusicInfoChanged', syncPlayback)
    global.state_event.off('mylistUpdated', scheduleAutoLibrarySnapshot)
    global.app_event.off('myListMusicUpdate', onListUpdate)
    global.app_event.off('playerPlaying', scheduleAutoLibrarySnapshot)
    global.app_event.off('musicToggled', onTrackEnd)
    global.app_event.off('stop', onTrackEnd)
    finishDaily?.(null)
    if (snapshotTimer != null) BackgroundTimer.clearTimeout(snapshotTimer)
    snapshotTimer = undefined
    lyric.setEnabled(false)
    dispose = undefined
  }
  return dispose
}
