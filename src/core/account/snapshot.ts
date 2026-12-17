import { LIST_IDS } from '@/config/constant'
import defaultSetting from '@/config/defaultSetting'
import { setFontSize, setLanguage, updateSetting } from '@/core/common'
import { persistLayout, readAtmosphere, replaceAtmosphere } from '@/core/homeLayout'
import { getListMusics } from '@/core/list'
import { setPlaybackRate as setLyricRate, toggleRoma, toggleTranslation } from '@/core/lyric'
import { getTasteSeedSync, saveTasteSeed } from '@/core/music/tasteOnboarding'
import { readPinnedPlaylists, replacePinnedPlaylists } from '@/core/pinnedPlaylists'
import { getListening, replaceOnlineListening, validRecord } from '@/core/player/listening'
import { getRecentTracks, recentLimit, replaceRecentTracks } from '@/core/player/recent'
import { exportPlaylistCovers, savePlaylistCover } from '@/core/playlistCover'
import { applyTheme } from '@/core/theme'
import { isInitialized, setPlaybackRate } from '@/plugins/player'
import { saveData } from '@/plugins/storage'
import commonState from '@/store/common/state'
import { state as dislikeState } from '@/store/dislikeList/state'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'
import { getTheme } from '@/theme/themes'
import { getListMusicSync } from '@/utils/listManage'
import { orderCovers, orderListening, same, type Snapshot } from './merge'

export { mergeSnapshots, type Snapshot } from './merge'

type Track = LX.Music.MusicInfo
type SettingKey = keyof LX.AppSetting
const localOnly = new Set<SettingKey>([
  'version', 'common.apiSource', 'common.isAgreePact', 'common.useSystemFileSelector', 'sync.enable',
  'player.timeoutExit', 'player.volume', 'player.cacheSize', 'player.isEnableAudioOffload',
  'desktopLyric.position.x', 'desktopLyric.position.y', 'desktopLyric.enable', 'lyric.displayMode',
])
const settingKeys = (Object.keys(defaultSetting) as SettingKey[]).filter(key => !localOnly.has(key))
const validStrings = (items: unknown) => Array.isArray(items) && items.every(item => typeof item == 'string' && item)
const validCover = (uri: string) => typeof uri == 'string' && /^(https?:\/\/|data:image\/(jpeg|png|webp);base64,)/i.test(uri)
const localPath = /^(file:|content:|\/(?!\/))/i
const validSong = (song: Track) => typeof song?.id == 'string' && song.id &&
  typeof song.name == 'string' && typeof song.singer == 'string' && song.meta?.songId != null &&
  !('filePath' in song.meta) && (song.meta.picUrl == null || (typeof song.meta.picUrl == 'string' && !localPath.test(song.meta.picUrl))) &&
  ['kw', 'kg', 'tx', 'wy', 'mg'].includes(song.source)
const validSongs = (songs: Track[]) => Array.isArray(songs) && songs.every(validSong)

const validSettings = (settings: Snapshot['settings']) => {
  if (!settings || typeof settings != 'object' || Array.isArray(settings)) return false
  return (Object.keys(settings) as SettingKey[]).every(key => {
    if (!settingKeys.includes(key)) return false
    const value = settings[key]
    switch (key) {
      case 'common.langId': return typeof value == 'string' && ['zh_cn', 'zh_tw', 'en_us'].includes(value)
      case 'home.hiddenSections':
      case 'home.sectionOrder': return validStrings(value)
      case 'player.eqBands': return Array.isArray(value) && value.length == 5 && value.every(n => typeof n == 'number' && Math.abs(n) <= 12)
      case 'player.eqPreset': return typeof value == 'string' && ['off', 'pop', 'bass', 'vocal', 'night', 'custom'].includes(value)
      case 'player.playbackRate': return typeof value == 'number' && value >= 0.6 && value <= 2
      default: return typeof value == typeof defaultSetting[key]
    }
  })
}

// Never pass account state, source scripts or remote local-file references to the stores.
export const parseSnapshot = (value: unknown): Snapshot => {
  const data = value as Snapshot
  const ids = new Set<string>([LIST_IDS.DEFAULT, LIST_IDS.LOVE])
  const validPlaylist = (item: LX.List.UserListInfoFull) => {
    if (!item?.id || typeof item.id != 'string' || ids.has(item.id) || item.id == LIST_IDS.TEMP || item.id == LIST_IDS.DOWNLOAD ||
      typeof item.name != 'string' || !validSongs(item.list)) return false
    ids.add(item.id)
    return true
  }
  if (data?.version !== 1 || !validSettings(data.settings) || !Number.isFinite(data.fontSize) || data.fontSize <= 0 ||
    !['seasonal', 'atmosphere', 'classic'].includes(data.atmosphere?.homeStyle) ||
    typeof data.atmosphere.showSeasonal != 'boolean' || typeof data.atmosphere.weatherEffects != 'boolean' ||
    !validStrings(data.taste?.artists) || !validStrings(data.taste?.genres) ||
    !validSongs(data.library?.defaultList) || !validSongs(data.library.loveList) ||
    !Array.isArray(data.library.userList) || !data.library.userList.every(validPlaylist) ||
    !validStrings(data.pinned) || !validStrings(data.dislikes) ||
    !data.covers || typeof data.covers != 'object' || Array.isArray(data.covers) ||
    !Object.entries(data.covers).every(([id, uri]) => ids.has(id) && validCover(uri)) ||
    !validSongs(data.recent) || data.recent.length > recentLimit ||
    !Array.isArray(data.listening) || !data.listening.every(record => validRecord(record) && validSong(record.song))) {
    throw new Error('同步数据格式错误')
  }
  return data
}

const online = (song: Track) => song.source != 'local'
const readTracks = async(id: string) => (await getListMusics(id)).filter(online)

export const readSnapshot = async(): Promise<Snapshot> => {
  const [defaultList, loveList, userList, pinned, covers, atmosphere] = await Promise.all([
    readTracks(LIST_IDS.DEFAULT), readTracks(LIST_IDS.LOVE),
    Promise.all(listState.userList.map(async list => ({ ...list, list: await readTracks(list.id) }))),
    readPinnedPlaylists(), exportPlaylistCovers(), readAtmosphere(),
  ])
  const ids = new Set<string>([LIST_IDS.DEFAULT, LIST_IDS.LOVE, ...userList.map(list => list.id)])
  const data: Snapshot = {
    version: 1,
    settings: Object.fromEntries(settingKeys.map(key => [key, settingState.setting[key]])),
    fontSize: commonState.fontSize,
    atmosphere,
    taste: getTasteSeedSync(),
    library: { defaultList, loveList, userList },
    pinned: pinned.filter(id => ids.has(id)),
    covers: orderCovers(Object.fromEntries(Object.entries(covers).filter(([id, uri]) => ids.has(id) && validCover(uri)))),
    dislikes: dislikeState.dislikeInfo.rules.split('\n').filter(Boolean),
    recent: getRecentTracks().filter(online),
    listening: getListening().filter(record => online(record.song)).sort(orderListening),
  }
  // Listening counters and song metadata can change while a request is in flight.
  return parseSnapshot(JSON.parse(JSON.stringify(data, (key, value: unknown) => {
    if (key == 'filePath' || (key == 'picUrl' && typeof value == 'string' && localPath.test(value))) return undefined
    return value
  })))
}

const keepFiles = (current: Track[], songs: Track[]) => {
  const result = [...songs]
  current.forEach((song, i) => {
    if (song.source == 'local') result.splice(i, 0, song)
  })
  return result
}

const applySettings = async(settings: Snapshot['settings']) => {
  const before = settingState.setting
  const changed = settingKeys.filter(key => key in settings && !same(before[key], settings[key]))
  if (!changed.length) return
  updateSetting(Object.fromEntries(changed.map(key => [key, settings[key]])))
  const current = settingState.setting
  const lang = current['common.langId']
  if (changed.includes('common.langId') && lang) setLanguage(lang)
  if (changed.some(key => key.startsWith('theme.'))) applyTheme(await getTheme())
  if (changed.includes('player.eqBands')) await saveData('player.eqBands', current['player.eqBands'])
  if (changed.includes('home.sectionOrder') || changed.includes('home.hiddenSections')) {
    await persistLayout({ 'home.sectionOrder': current['home.sectionOrder'], 'home.hiddenSections': current['home.hiddenSections'] })
  }
  if (changed.includes('player.playbackRate')) {
    if (isInitialized()) await setPlaybackRate(current['player.playbackRate'])
    await setLyricRate(current['player.playbackRate'])
  }
  if (changed.includes('player.isShowLyricTranslation')) await toggleTranslation(current['player.isShowLyricTranslation'])
  if (changed.includes('player.isShowLyricRoma')) await toggleRoma(current['player.isShowLyricRoma'])
}

export const applySnapshot = async(data: Snapshot, current?: Snapshot): Promise<void> => {
  const before = current ?? await readSnapshot()
  if (!same(before.library, data.library)) {
    const { defaultList, loveList, userList } = data.library
    await global.list_event.list_data_overwrite({
      defaultList: keepFiles(getListMusicSync(LIST_IDS.DEFAULT), defaultList),
      loveList: keepFiles(getListMusicSync(LIST_IDS.LOVE), loveList),
      userList: userList.map(item => ({ ...item, list: keepFiles(getListMusicSync(item.id), item.list) })),
    }, true)
  }
  if (!same(before.pinned, data.pinned)) await replacePinnedPlaylists(data.pinned)
  for (const id of new Set([...Object.keys(before.covers), ...Object.keys(data.covers)])) {
    if (before.covers[id] !== data.covers[id]) await savePlaylistCover(id, data.covers[id] ?? null)
  }
  if (!same(before.dislikes, data.dislikes)) await global.dislike_event.dislike_data_overwrite(data.dislikes.join('\n'), true)
  if (!same(before.recent, data.recent)) await replaceRecentTracks(keepFiles(getRecentTracks(), data.recent))
  if (!same(before.listening, data.listening)) await replaceOnlineListening(data.listening)
  if (!same(before.taste, data.taste)) await saveTasteSeed(data.taste)
  if (!same(before.atmosphere, data.atmosphere)) await replaceAtmosphere(data.atmosphere)
  if (before.fontSize != data.fontSize) setFontSize(data.fontSize)
  await applySettings(data.settings)
}
