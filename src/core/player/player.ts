import { getDuration, getPosition, isInitialized, initial as playerInitial, isEmpty, setPause, setResource, setStop, initTrackInfo } from '@/plugins/player'
import {
  setStatusText,
} from '@/core/player/playStatus'
import playerState from '@/store/player/state'
import playerActions from '@/store/player/action'
import settingState from '@/store/setting/state'
import {
  getList,
  setPlayMusicInfo,
  setMusicInfo,
  setPlayListId,
} from '@/core/player/playInfo'
import {
  clearPlayedList,
  addPlayedList,
  removePlayedList,
} from '@/core/player/playedList'
import {
  clearTempPlayeList,
  removeTempPlayList,
} from '@/core/player/tempPlayList'
import { getMusicUrl, getPicPath, getLyricInfo } from '@/core/music'
import { handleGetOnlineMusicUrl } from '@/core/music/utils'
import { cancelTrackRadio, fetchAutoplayTracks } from '@/core/music/autoplay'
import { getOfflineTrack, hasDownload, type OfflineTrack } from '@/core/music/offline'
import { IkunQueue, type IkunStream, usesIkun } from '@/core/music/ikun'
import { songKey } from '@/core/search/catalog'
import { qualitys, removeMusicUrl, saveMusicUrl } from '@/utils/data'
import { getListMusicSync } from '@/utils/listManage'
import { getCurrentPlayback } from '@/plugins/player/playList'
import { requestMsg } from '@/utils/message'
import { isAndroidAudioActive } from '@/utils/nativeModules/audioDevice'
import { getRandom } from '@/utils/common'
import { filterList } from './utils'
import { cancelFade, fadeInPlayback, fadeOutThen, getPlaybackIntent } from './fade'
import { cancelTimeoutExit, isStoppingAfterCurrentTrack } from './timeoutExit'
import BackgroundTimer from 'react-native-background-timer'
import { checkIgnoringBatteryOptimization, checkNotificationPermission, debounceBackgroundTimer, toast } from '@/utils/tools'
import { LIST_IDS } from '@/config/constant'
import { addListMusics, removeListMusics, setTempList } from '@/core/list'
import { addDislikeInfo, hasDislike } from '@/core/dislikeList'

// import { checkMusicFileAvailable } from '@renderer/utils/music'

const createDelayNextTimeout = (delay: number) => {
  let timeout: number | null
  const clearDelayNextTimeout = () => {
    // console.log(this.timeout)
    if (timeout) {
      BackgroundTimer.clearTimeout(timeout)
      timeout = null
    }
  }

  const addDelayNextTimeout = () => {
    clearDelayNextTimeout()
    timeout = BackgroundTimer.setTimeout(() => {
      timeout = null
      if (global.lx.isPlayedStop) return
      console.log('delay next timeout timeout', delay)
      void playNext(true)
    }, delay)
  }

  return {
    clearDelayNextTimeout,
    addDelayNextTimeout,
  }
}
const { addDelayNextTimeout, clearDelayNextTimeout } = createDelayNextTimeout(5000)
const { addDelayNextTimeout: addLoadTimeout, clearDelayNextTimeout: clearLoadTimeout } = createDelayNextTimeout(100000)

const createGettingUrlId = (musicInfo: LX.Music.MusicInfo | LX.Download.ListItem) => {
  const tInfo = 'progress' in musicInfo ? musicInfo.metadata.musicInfo.meta.toggleMusicInfo : musicInfo.meta.toggleMusicInfo
  return `${musicInfo.id}_${tInfo?.id ?? ''}`
}
/**
 * 检查音乐信息是否已更改
 */
const diffCurrentMusicInfo = (curMusicInfo: LX.Music.MusicInfo | LX.Download.ListItem): boolean => {
  // return curMusicInfo !== playerState.playMusicInfo.musicInfo || playerState.isPlay
  return createGettingUrlId(curMusicInfo) != global.lx.gettingUrlId || curMusicInfo.id != playerState.playMusicInfo.musicInfo?.id || playerState.isPlay
}

let cancelDelayRetry: (() => void) | null = null
const delayRetry = async(musicInfo: LX.Music.MusicInfo | LX.Download.ListItem, isRefresh = false): Promise<string | null> => {
  // if (cancelDelayRetry) cancelDelayRetry()
  return new Promise<string | null>((resolve, reject) => {
    const time = getRandom(2, 6)
    setStatusText(global.i18n.t('player__getting_url_delay_retry', { time }))
    const tiemout = setTimeout(() => {
      getMusicPlayUrl(musicInfo, isRefresh, true).then((result) => {
        cancelDelayRetry = null
        resolve(result)
      }).catch(async(err: any) => {
        cancelDelayRetry = null
        reject(err)
      })
    }, time * 1000)
    cancelDelayRetry = () => {
      clearTimeout(tiemout)
      cancelDelayRetry = null
      resolve(null)
    }
  })
}
const getMusicPlayUrl = async(musicInfo: LX.Music.MusicInfo | LX.Download.ListItem, isRefresh = false, isRetryed = false): Promise<string | null> => {
  // this.musicInfo.url = await getMusicPlayUrl(targetSong, type)
  setStatusText(global.i18n.t('player__getting_url'))
  addLoadTimeout()

  const selection = playerState.playMusicInfo.quality
  const quality = selection?.apiId == settingState.setting['common.apiSource'] ? selection.type : undefined
  const toggleMusicInfo = ('progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo).meta.toggleMusicInfo

  return (toggleMusicInfo && !quality ? getMusicUrl({
    musicInfo: toggleMusicInfo,
    isRefresh,
    allowToggleSource: false,
  }) : Promise.reject(new Error('not found'))).catch(async() => {
    return getMusicUrl({
      musicInfo,
      quality,
      allowToggleSource: !quality,
      isRefresh,
      onToggleSource(mInfo) {
        if (diffCurrentMusicInfo(musicInfo)) return
        setStatusText(global.i18n.t('toggle_source_try'))
      },
    })
  }).then(url => {
    if (global.lx.isPlayedStop || diffCurrentMusicInfo(musicInfo)) return null

    return url
  }).catch(async err => {
    // console.log('err', err.message)
    if (global.lx.isPlayedStop ||
      diffCurrentMusicInfo(musicInfo) ||
      err.message == requestMsg.cancelRequest) return null

    if (err.message == requestMsg.tooManyRequests) return delayRetry(musicInfo, isRefresh)

    if (!isRetryed) return getMusicPlayUrl(musicInfo, isRefresh, true)

    throw err
  })
}

const startOffline = (song: LX.Music.MusicInfo | LX.Download.ListItem, file: OfflineTrack, time: number, shouldPlay = true) => {
  qualityFallback = null
  clearLoadTimeout()
  clearDelayNextTimeout()
  setStatusText('')
  playerActions.setTrackQuality({
    apiId: settingState.setting['common.apiSource'],
    localFormat: file.format,
    unavailable: playerState.playMusicInfo.quality?.unavailable ?? [],
  })
  setResource(song, file.uri, time, shouldPlay)
}

export const setMusicUrl = (musicInfo: LX.Music.MusicInfo | LX.Download.ListItem, isRefresh?: boolean) => {
  // addLoadTimeout()
  if (!diffCurrentMusicInfo(musicInfo)) return
  if (cancelDelayRetry) cancelDelayRetry()
  cancelQueues()
  if (!isRefresh && hasDownload(musicInfo.id)) {
    global.lx.gettingUrlId = createGettingUrlId(musicInfo)
    void getOfflineTrack(musicInfo.id).catch(() => {
      toast(global.i18n.t('music_index_error'))
      return null
    }).then(file => {
      if (diffCurrentMusicInfo(musicInfo) || global.lx.isPlayedStop) return
      global.lx.gettingUrlId = ''
      if (file) startOffline(musicInfo, file, playerState.progress.nowPlayTime)
      else setMusicUrl(musicInfo, true)
    })
    return
  }
  if (!('progress' in musicInfo) && musicInfo.source != 'local' && usesIkun()) {
    clearLoadTimeout()
    clearDelayNextTimeout()
    activeQueue = new IkunQueue(musicInfo)
    activeQueue.time = playerState.progress.nowPlayTime
    void loadIkun(activeQueue)
    return
  }
  global.lx.gettingUrlId = createGettingUrlId(musicInfo)
  void getMusicPlayUrl(musicInfo, isRefresh).then((url) => {
    if (!url) return
    setResource(musicInfo, url, playerState.progress.nowPlayTime)
  }).catch((err: any) => {
    console.log(err)
    setStatusText(err.message as string)
    global.app_event.error()
    addDelayNextTimeout()
  }).finally(() => {
    if (musicInfo === playerState.playMusicInfo.musicInfo) {
      global.lx.gettingUrlId = ''
      clearLoadTimeout()
    }
  })
}

let activeQueue: IkunQueue | null = null
let pendingQuality: IkunQueue | null = null
let resolvedStream: IkunStream | null = null

const cancelQueues = () => {
  pendingQuality?.cancel()
  pendingQuality = null
  if (activeQueue) {
    activeQueue.cancel()
    activeQueue = null
    global.lx.gettingUrlId = ''
  }
}

const currentQueue = () => activeQueue?.current && activeQueue.song === playerState.playMusicInfo.musicInfo ? activeQueue : null

const startStream = (queue: IkunQueue, stream: IkunStream, unavailable: LX.Quality[]) => {
  activeQueue = queue
  playerActions.setTrackQuality({ apiId: queue.apiId, type: queue.quality, track: stream.track, unavailable })
  setStatusText('')
  queue.watch(retryIkunSource, true)
  setResource(queue.song, stream.url, queue.time, queue.shouldPlay)
}

const loadIkun = async(queue: IkunQueue) => {
  global.lx.gettingUrlId = createGettingUrlId(queue.song)
  const stream = await queue.next(source => {
    const label = global.i18n.t(`source_${source}`)
    setStatusText(`${global.i18n.t('player__getting_url')} ${label}`)
  })
  if (activeQueue !== queue) return
  global.lx.gettingUrlId = ''
  if (queue !== currentQueue()) return
  if (stream) {
    startStream(queue, stream, playerState.playMusicInfo.quality?.unavailable ?? [])
    return
  }

  activeQueue = null
  if (restoreTrackQuality(queue.time)) return
  setStatusText(global.i18n.t('player__error'))
  global.app_event.error()
  if (queue.shouldPlay) addDelayNextTimeout()
}

export const retryIkunSource = (preview = false) => {
  const queue = currentQueue()
  if (!queue) return false
  const stream = queue.stream
  if (!stream) return true
  queue.clearTimer()
  queue.stream = null
  global.lx.gettingUrlId = createGettingUrlId(queue.song)
  void removeMusicUrl(stream.track, stream.quality)
  void setPause()
  void getPosition().then(position => {
    if (queue !== currentQueue()) return
    if (!preview) queue.time = position || playerState.progress.nowPlayTime || queue.time
    void loadIkun(queue)
  })
  return true
}

export const watchIkunBuffering = () => {
  const queue = currentQueue()
  if (!queue) return false
  queue.watch(retryIkunSource)
  return true
}

export const handleIkunPlaying = () => {
  const queue = currentQueue()
  const stream = queue?.stream
  if (!queue || !stream) return
  queue.clearTimer()
  void getDuration().then(duration => {
    if (queue !== currentQueue() || queue.stream !== stream) return
    const expected = queue.song.interval ? queue.song.interval.split(':').reduce((time, part) => time * 60 + Number(part), 0) : 0
    if (duration > 0 && duration <= 35 && expected >= 60) {
      retryIkunSource(true)
      return
    }
    // Ignore failed attempts, preview streams and repeat Playing events after buffering.
    const switched = stream.track.source != (resolvedStream?.track.source ?? queue.song.source)
    const changed = stream.quality != (resolvedStream?.quality ?? settingState.setting['player.playQuality'])
    resolvedStream = stream
    if (switched || changed) {
      const source = global.i18n.t(`source_${stream.track.source}`)
      const type = qualitys.find(type => type == stream.quality)
      const quality = type ? global.i18n.t(`play_quality_${type}`) : stream.quality
      global.app_event.sourceNotice(switched
        ? { label: global.i18n.t('source_notice_switched', { source }), detail: quality }
        : { label: global.i18n.t('source_notice_quality', { source, quality }) })
    }
    void saveMusicUrl(stream.track, stream.quality, stream.url)
  })
}

// Keep the last working stream while switching quality on the same song.
let qualityFallback: {
  song: LX.Music.MusicInfoOnline
  url: string
  time: number
  shouldPlay: boolean
  previous: typeof playerState.playMusicInfo.quality
  queue: IkunQueue | null
} | null = null

export const isSwitchPlaybackActive = () => qualityFallback?.shouldPlay === true

export const restoreTrackQuality = (position?: number) => {
  const fallback = qualityFallback
  qualityFallback = null
  const { musicInfo, quality } = playerState.playMusicInfo
  if (!fallback || musicInfo !== fallback.song || !quality?.type || quality.apiId != settingState.setting['common.apiSource']) return false

  playerActions.setTrackQuality({
    ...fallback.previous,
    apiId: quality.apiId,
    unavailable: [...quality.unavailable, quality.type],
  })
  setStatusText('')
  activeQueue = fallback.queue
  const time = position ?? (playerState.progress.nowPlayTime || fallback.time)
  if (activeQueue) {
    activeQueue.shouldPlay = fallback.shouldPlay
    activeQueue.time = time
    activeQueue.watch(retryIkunSource)
  }
  setResource(musicInfo, fallback.url, time, fallback.shouldPlay)
  toast(global.i18n.t('play_quality_restored'), 'long')
  return true
}

export const switchTrackQuality = async(quality: LX.Quality | OfflineTrack) => {
  const current = playerState.playMusicInfo
  const { musicInfo } = current
  if (!musicInfo || 'progress' in musicInfo || musicInfo.source == 'local') return

  if (typeof quality == 'object') {
    const playback = await getCurrentPlayback(musicInfo.id)
    if (current !== playerState.playMusicInfo) return
    cancelQueues()
    cancelDelayRetry?.()
    global.lx.gettingUrlId = ''
    startOffline(musicInfo, quality, playback?.time ?? playerState.progress.nowPlayTime, playback?.shouldPlay)
    return
  }

  const apiId = settingState.setting['common.apiSource']
  const previous = current.quality?.apiId == apiId ? current.quality : undefined
  const unavailable = previous?.unavailable ?? []
  pendingQuality?.cancel()
  const queue = pendingQuality = usesIkun() ? new IkunQueue(musicInfo, quality) : null
  const finishRequest = () => {
    if (pendingQuality !== queue) return false
    pendingQuality = null
    return current === playerState.playMusicInfo && apiId == settingState.setting['common.apiSource']
  }
  let url: string
  try {
    const stream = queue ? await queue.next() : await handleGetOnlineMusicUrl({
      musicInfo, quality, isRefresh: true, allowToggleSource: false, onToggleSource() {},
    })
    if (!stream || (stream.quality != quality && !(quality == 'flac24bit' && stream.quality == 'flac'))) throw new Error('Requested quality unavailable')
    url = stream.url
  } catch (error) {
    if (!finishRequest()) return
    playerActions.setTrackQuality({ ...previous, apiId, unavailable: [...unavailable, quality] })
    throw error
  }

  const playback = await getCurrentPlayback(musicInfo.id)
  if (!finishRequest()) return
  const shouldPlay = playback?.shouldPlay ?? !!global.lx.gettingUrlId
  const time = playback?.time ?? playerState.progress.nowPlayTime
  const oldQueue = currentQueue()
  qualityFallback = playback ? { ...playback, song: musicInfo, previous, queue: oldQueue } : null
  if (oldQueue?.stream) oldQueue.clearTimer()
  else activeQueue?.cancel()
  cancelDelayRetry?.()
  global.lx.gettingUrlId = ''
  clearLoadTimeout()
  clearDelayNextTimeout()
  if (queue?.stream) {
    queue.time = time
    queue.shouldPlay = shouldPlay
    startStream(queue, queue.stream, unavailable)
    return
  }
  activeQueue = null
  playerActions.setTrackQuality({ apiId, type: quality, unavailable })
  setStatusText('')
  setResource(musicInfo, url, time, shouldPlay)
}

// 恢复上次播放的状态
const handleRestorePlay = async(restorePlayInfo: LX.Player.SavedPlayInfo) => {
  const musicInfo = playerState.playMusicInfo.musicInfo
  if (!musicInfo) return

  setTimeout(() => {
    global.app_event.setProgress(settingState.setting['player.isSavePlayTime'] ? restorePlayInfo.time : 0, restorePlayInfo.maxTime)
  })

  const playMusicInfo = playerState.playMusicInfo

  void initTrackInfo(musicInfo, playerState.musicInfo)

  void getPicPath({ musicInfo, listId: playMusicInfo.listId }).then((url: string) => {
    if (
      musicInfo.id != playMusicInfo.musicInfo?.id ||
      playerState.musicInfo.pic == url ||
      playerState.loadErrorPicUrl == url
    ) return
    setMusicInfo({ pic: url })
    global.app_event.picUpdated()
  })

  void getLyricInfo({ musicInfo }).then((lyricInfo) => {
    if (musicInfo.id != playMusicInfo.musicInfo?.id) return
    setMusicInfo({
      lrc: lyricInfo.lyric,
      tlrc: lyricInfo.tlyric,
      lxlrc: lyricInfo.lxlyric,
      rlrc: lyricInfo.rlyric,
      rawlrc: lyricInfo.rawlrcInfo.lyric,
    })
    global.app_event.lyricUpdated()
  }).catch((err) => {
    console.log(err)
    if (musicInfo.id != playMusicInfo.musicInfo?.id) return
    setStatusText(global.i18n.t('lyric__load_error'))
  })

  if (settingState.setting['player.togglePlayMethod'] == 'random' && !playMusicInfo.isTempPlay) addPlayedList(playMusicInfo as LX.Player.PlayMusicInfo)
}


const debouncePlay = debounceBackgroundTimer((musicInfo: LX.Player.PlayMusic) => {
  setMusicUrl(musicInfo)

  void getPicPath({ musicInfo, listId: playerState.playMusicInfo.listId }).then((url: string) => {
    if (
      musicInfo.id != playerState.playMusicInfo.musicInfo?.id ||
      playerState.musicInfo.pic == url ||
      playerState.loadErrorPicUrl == url) return
    setMusicInfo({ pic: url })
    global.app_event.picUpdated()
  })

  void getLyricInfo({ musicInfo }).then((lyricInfo) => {
    if (musicInfo.id != playerState.playMusicInfo.musicInfo?.id) return
    setMusicInfo({
      lrc: lyricInfo.lyric,
      tlrc: lyricInfo.tlyric,
      lxlrc: lyricInfo.lxlyric,
      rlrc: lyricInfo.rlyric,
      rawlrc: lyricInfo.rawlrcInfo.lyric,
    })
    global.app_event.lyricUpdated()
  }).catch((err) => {
    console.log(err)
    if (musicInfo.id != playerState.playMusicInfo.musicInfo?.id) return
    setStatusText(global.i18n.t('lyric__load_error'))
  })
}, 200)

// 处理音乐播放
const handlePlay = async() => {
  cancelFocusResume()
  cancelAutoplay()
  resolvedStream = null
  cancelFade()
  cancelQueues()
  qualityFallback = null
  if (!isInitialized()) {
    await checkNotificationPermission()
    void checkIgnoringBatteryOptimization()
    await playerInitial({
      volume: settingState.setting['player.volume'],
      playRate: settingState.setting['player.playbackRate'],
      cacheSize: settingState.setting['player.cacheSize'] ? parseInt(settingState.setting['player.cacheSize']) : 0,
      isHandleAudioFocus: settingState.setting['player.isHandleAudioFocus'],
      isEnableAudioOffload: settingState.setting['player.isEnableAudioOffload'],
    })
  }

  if (global.lx.isPlayedStop || isStoppingAfterCurrentTrack()) cancelTimeoutExit()
  resetRandomNextMusicInfo()

  if (global.lx.restorePlayInfo) {
    void handleRestorePlay(global.lx.restorePlayInfo)
    global.lx.restorePlayInfo = null
    return
  }

  const playMusicInfo = playerState.playMusicInfo
  const musicInfo = playMusicInfo.musicInfo

  if (!musicInfo) return

  await setStop()
  global.app_event.pause()

  clearDelayNextTimeout()
  clearLoadTimeout()


  if (settingState.setting['player.togglePlayMethod'] == 'random' && !playMusicInfo.isTempPlay) addPlayedList(playMusicInfo as LX.Player.PlayMusicInfo)

  debouncePlay(musicInfo)
}

/**
 * 播放列表内歌曲
 * @param listId 列表id
 * @param id 歌曲id
 */
export const playListById = async(listId: string, id: string) => {
  const prevListId = playerState.playInfo.playerListId
  setPlayListId(listId)
  const musicInfo = getList(listId).find(m => m.id == id)
  if (!musicInfo) return
  setPlayMusicInfo(listId, musicInfo)
  if (settingState.setting['player.isAutoCleanPlayedList'] || prevListId != listId) clearPlayedList()
  clearTempPlayeList()
  await handlePlay()
}

/**
 * 播放列表内歌曲
 * @param listId 列表id
 * @param index 播放的歌曲位置
 */
export const playList = async(listId: string, index: number) => {
  const prevListId = playerState.playInfo.playerListId
  setPlayListId(listId)
  setPlayMusicInfo(listId, getList(listId)[index])
  if (settingState.setting['player.isAutoCleanPlayedList'] || prevListId != listId) clearPlayedList()
  clearTempPlayeList()
  await handlePlay()
}

const handleToggleStop = async() => {
  await stop()
  setTimeout(() => {
    setPlayMusicInfo(null, null)
  })
}


const randomNextMusicInfo = {
  info: null as LX.Player.PlayMusicInfo | null,
  // index: -1,
}
export const resetRandomNextMusicInfo = () => {
  if (randomNextMusicInfo.info) {
    randomNextMusicInfo.info = null
    // randomNextMusicInfo.index = -1
  }
}

const canAutoplay = () => {
  const mode = settingState.setting['player.togglePlayMethod']
  return settingState.setting['player.isAutoplay'] && (mode == 'list' || mode == 'listLoop') &&
    !global.lx.isPlayedStop && !isStoppingAfterCurrentTrack()
}

// The preloader and Next can reach the tail simultaneously. Share both the
// lookup and the append, and discard the result if playback moved elsewhere.
interface AutoplayBatch {
  current: LX.Player.PlayMusic
  listId: string | null
  list: LX.Music.MusicInfo[]
  ids: string[]
  tracks: Promise<LX.Music.MusicInfoOnline[]>
  append?: Promise<void>
}
let autoplayBatch: AutoplayBatch | null = null

const cancelAutoplay = () => {
  autoplayBatch = null
  cancelTrackRadio()
}

const queueChanged = ({ listId, ids }: AutoplayBatch) => {
  if (!listId) return false
  const list = getListMusicSync(listId)
  return ids.length != list.length || ids.some((id, index) => id != list[index].id)
}

const prepareAutoplay = (listId: string | null, current: LX.Player.PlayMusic) => {
  if (autoplayBatch?.current === current && autoplayBatch.listId == listId && !queueChanged(autoplayBatch)) return autoplayBatch
  const seed = 'progress' in current ? current.metadata.musicInfo : current
  const list = listId ? getListMusicSync(listId) : [seed]
  const ids = list.map(song => song.id)
  const tracks = fetchAutoplayTracks(seed, [...ids, ...list.map(songKey)])
  autoplayBatch = { current, listId, list, ids, tracks }
  return autoplayBatch
}

const appendAutoplay = async(batch: AutoplayBatch, tracks: LX.Music.MusicInfoOnline[]) => {
  // A saved playlist must stay untouched. Keep its history available for Previous.
  if (batch.listId == LIST_IDS.TEMP) {
    await addListMusics(batch.listId, tracks, 'bottom')
    batch.ids.push(...tracks.map(song => song.id))
  } else {
    await setTempList('radio__' + batch.current.id, [...batch.list, ...tracks], global.i18n.t('autoplay_title'))
  }
  if (batch === autoplayBatch && !queueChanged(batch)) toast(global.i18n.t('autoplay_appended', { count: tracks.length }))
}

const autoplayNext = async(batch: AutoplayBatch, preload: boolean): Promise<LX.Player.PlayMusicInfo | null> => {
  const tracks = (await batch.tracks).filter(song => !hasDislike(song))
  if (!tracks.length || batch !== autoplayBatch || !canAutoplay() || playerState.tempPlayList.length || queueChanged(batch)) return null
  if (!preload || batch.listId == LIST_IDS.TEMP) {
    batch.append ??= appendAutoplay(batch, tracks)
    await batch.append
  }
  return { musicInfo: tracks[0], listId: LIST_IDS.TEMP, isTempPlay: false }
}

export const getNextPlayMusicInfo = async(): Promise<LX.Player.PlayMusicInfo | null> => {
  if (playerState.tempPlayList.length) { // 如果稍后播放列表存在歌曲则直接播放改列表的歌曲
    const playMusicInfo = playerState.tempPlayList[0]
    return playMusicInfo
  }

  if (playerState.playMusicInfo.musicInfo == null) return null

  if (randomNextMusicInfo.info) return randomNextMusicInfo.info

  const playMusicInfo = playerState.playMusicInfo
  const playInfo = playerState.playInfo
  // console.log(playInfo.playerListId)
  const currentListId = playInfo.playerListId
  if (!currentListId) return canAutoplay() ? autoplayNext(prepareAutoplay(null, playMusicInfo.musicInfo!), true) : null
  const currentList = getList(currentListId)

  const playedList = playerState.playedList
  if (playedList.length) { // 移除已播放列表内不存在原列表的歌曲
    let currentId: string
    if (playMusicInfo.isTempPlay) {
      const musicInfo = currentList[playInfo.playerPlayIndex]
      if (musicInfo) currentId = musicInfo.id
    } else {
      currentId = playMusicInfo.musicInfo!.id
    }
    // 从已播放列表移除播放列表已删除的歌曲
    let index
    for (index = playedList.findIndex(m => m.musicInfo.id === currentId) + 1; index < playedList.length; index++) {
      const playMusicInfo = playedList[index]
      const currentId = playMusicInfo.musicInfo.id
      if (playMusicInfo.listId == currentListId && !currentList.some(m => m.id === currentId)) {
        removePlayedList(index)
        continue
      }
      break
    }

    if (index < playedList.length) return playedList[index]
  }
  // const isCheckFile = findNum > 2 // 针对下载列表，如果超过两次都碰到无效歌曲，则过滤整个列表内的无效歌曲
  let { filteredList, playerIndex } = await filterList({ // 过滤已播放歌曲
    listId: currentListId,
    list: currentList,
    playedList,
    playerMusicInfo: currentList[playInfo.playerPlayIndex],
    isNext: true,
  })

  if (currentList.length && canAutoplay() && playerIndex == filteredList.length - 1) {
    const batch = prepareAutoplay(currentListId, playMusicInfo.musicInfo!)
    const next = await autoplayNext(batch, true)
    if (next) return next
  }
  if (!filteredList.length) return null
  // let currentIndex: number = filteredList.indexOf(currentList[playInfo.playerPlayIndex])
  if (playerIndex == -1 && filteredList.length) playerIndex = 0
  let nextIndex = playerIndex

  let togglePlayMethod = settingState.setting['player.togglePlayMethod']
  switch (togglePlayMethod) {
    case 'listLoop':
      nextIndex = playerIndex === filteredList.length - 1 ? 0 : playerIndex + 1
      break
    case 'random':
      nextIndex = getRandom(0, filteredList.length)
      break
    case 'list':
      nextIndex = playerIndex === filteredList.length - 1 ? -1 : playerIndex + 1
      break
    case 'singleLoop':
      break
    default:
      return null
  }
  if (nextIndex < 0) return null

  const nextPlayMusicInfo = {
    musicInfo: filteredList[nextIndex],
    listId: currentListId,
    isTempPlay: false,
  }

  if (togglePlayMethod == 'random') {
    randomNextMusicInfo.info = nextPlayMusicInfo
    // randomNextMusicInfo.index = nextIndex
  }
  return nextPlayMusicInfo
}

const handlePlayNext = async(playMusicInfo: LX.Player.PlayMusicInfo) => {
  setPlayMusicInfo(playMusicInfo.listId, playMusicInfo.musicInfo, playMusicInfo.isTempPlay)
  await handlePlay()
}

const playAutoplay = async(batch: AutoplayBatch, isAutoToggle: boolean) => {
  const next = await autoplayNext(batch, false).catch(error => {
    console.warn('Unable to extend playback queue', error)
    return null
  })
  if (batch !== autoplayBatch) return true
  autoplayBatch = null
  if (playerState.tempPlayList.length || queueChanged(batch) || (isAutoToggle && isStoppingAfterCurrentTrack())) {
    await playNext(isAutoToggle)
    return true
  }
  if (!next || !canAutoplay()) return false
  setPlayListId(LIST_IDS.TEMP)
  await handlePlayNext(next)
  return true
}

/**
 * 下一曲
 * @param isAutoToggle 是否自动切换
 * @returns
 */
export const playNext = async(isAutoToggle = false): Promise<void> => {
  if (isAutoToggle && isStoppingAfterCurrentTrack()) {
    cancelTimeoutExit()
    return pause()
  }
  if (playerState.tempPlayList.length) { // 如果稍后播放列表存在歌曲则直接播放改列表的歌曲
    const playMusicInfo = playerState.tempPlayList[0]
    removeTempPlayList(0)
    await handlePlayNext(playMusicInfo)
    return
  }

  const playMusicInfo = playerState.playMusicInfo
  const playInfo = playerState.playInfo
  if (playMusicInfo.musicInfo == null) return handleToggleStop()

  // console.log(playInfo.playerListId)
  const currentListId = playInfo.playerListId
  if (!currentListId) {
    if (canAutoplay() && await playAutoplay(prepareAutoplay(null, playMusicInfo.musicInfo), isAutoToggle)) return
    return handleToggleStop()
  }
  const currentList = getList(currentListId)

  const playedList = playerState.playedList

  if (playedList.length) { // 移除已播放列表内不存在原列表的歌曲
    let currentId: string
    if (playMusicInfo.isTempPlay) {
      const musicInfo = currentList[playInfo.playerPlayIndex]
      if (musicInfo) currentId = musicInfo.id
    } else {
      currentId = playMusicInfo.musicInfo.id
    }
    // 从已播放列表移除播放列表已删除的歌曲
    let index
    for (index = playedList.findIndex(m => m.musicInfo.id === currentId) + 1; index < playedList.length; index++) {
      const playMusicInfo = playedList[index]
      const currentId = playMusicInfo.musicInfo.id
      if (playMusicInfo.listId == currentListId && !currentList.some(m => m.id === currentId)) {
        removePlayedList(index)
        continue
      }
      break
    }

    if (index < playedList.length) {
      await handlePlayNext(playedList[index])
      return
    }
  }
  if (randomNextMusicInfo.info) {
    await handlePlayNext(randomNextMusicInfo.info)
    return
  }
  // const isCheckFile = findNum > 2 // 针对下载列表，如果超过两次都碰到无效歌曲，则过滤整个列表内的无效歌曲
  let { filteredList, playerIndex } = await filterList({ // 过滤已播放歌曲
    listId: currentListId,
    list: currentList,
    playedList,
    playerMusicInfo: currentList[playInfo.playerPlayIndex],
    isNext: true,
  })

  if (currentList.length && canAutoplay() && playerIndex == filteredList.length - 1) {
    if (await playAutoplay(prepareAutoplay(currentListId, playMusicInfo.musicInfo), isAutoToggle)) return
  }
  if (!filteredList.length) return handleToggleStop()
  // let currentIndex: number = filteredList.indexOf(currentList[playInfo.playerPlayIndex])
  if (playerIndex == -1 && filteredList.length) playerIndex = 0
  let nextIndex = playerIndex

  let togglePlayMethod = settingState.setting['player.togglePlayMethod']
  if (!isAutoToggle) {
    switch (togglePlayMethod) {
      case 'list':
      case 'singleLoop':
      case 'none':
        togglePlayMethod = 'listLoop'
    }
  }
  switch (togglePlayMethod) {
    case 'listLoop':
      nextIndex = playerIndex === filteredList.length - 1 ? 0 : playerIndex + 1
      break
    case 'random':
      nextIndex = getRandom(0, filteredList.length)
      break
    case 'list':
      nextIndex = playerIndex === filteredList.length - 1 ? -1 : playerIndex + 1
      break
    case 'singleLoop':
      break
    default:
      nextIndex = -1
      return
  }
  if (nextIndex < 0) return

  await handlePlayNext({
    musicInfo: filteredList[nextIndex],
    listId: currentListId,
    isTempPlay: false,
  })
}

/**
 * 上一曲
 */
export const playPrev = async(isAutoToggle = false): Promise<void> => {
  const playMusicInfo = playerState.playMusicInfo
  if (playMusicInfo.musicInfo == null) return handleToggleStop()
  const playInfo = playerState.playInfo

  const currentListId = playInfo.playerListId
  if (!currentListId) return handleToggleStop()
  const currentList = getList(currentListId)

  const playedList = playerState.playedList
  if (playedList.length) {
    let currentId: string
    if (playMusicInfo.isTempPlay) {
      const musicInfo = currentList[playInfo.playerPlayIndex]
      if (musicInfo) currentId = musicInfo.id
    } else {
      currentId = playMusicInfo.musicInfo.id
    }
    // 从已播放列表移除播放列表已删除的歌曲
    let index
    for (index = playedList.findIndex(m => m.musicInfo.id === currentId) - 1; index > -1; index--) {
      const playMusicInfo = playedList[index]
      const currentId = playMusicInfo.musicInfo.id
      if (playMusicInfo.listId == currentListId && !currentList.some(m => m.id === currentId)) {
        removePlayedList(index)
        continue
      }
      break
    }

    if (index > -1) {
      await handlePlayNext(playedList[index])
      return
    }
  }

  // const isCheckFile = findNum > 2
  let { filteredList, playerIndex } = await filterList({ // 过滤已播放歌曲
    listId: currentListId,
    list: currentList,
    playedList,
    playerMusicInfo: currentList[playInfo.playerPlayIndex],
    isNext: false,
  })
  if (!filteredList.length) return handleToggleStop()

  // let currentIndex = filteredList.indexOf(currentList[playInfo.playerPlayIndex])
  if (playerIndex == -1 && filteredList.length) playerIndex = 0
  let nextIndex = playerIndex
  if (!playMusicInfo.isTempPlay) {
    let togglePlayMethod = settingState.setting['player.togglePlayMethod']
    if (!isAutoToggle) {
      switch (togglePlayMethod) {
        case 'list':
        case 'singleLoop':
        case 'none':
          togglePlayMethod = 'listLoop'
      }
    }
    switch (togglePlayMethod) {
      case 'random':
        nextIndex = getRandom(0, filteredList.length)
        break
      case 'listLoop':
      case 'list':
        nextIndex = playerIndex === 0 ? filteredList.length - 1 : playerIndex - 1
        break
      case 'singleLoop':
        break
      default:
        nextIndex = -1
        return
    }
    if (nextIndex < 0) return
  }


  await handlePlayNext({
    musicInfo: filteredList[nextIndex],
    listId: currentListId,
    isTempPlay: false,
  })
}

// Media3 reports Paused before RemoteDuck. Only a track that was actually
// playing can resume, and any explicit transport action cancels that intent.
let focusTrack: { id: string } | null = null
export const rememberPlayingTrack = () => { focusTrack = { id: global.lx.playerTrackId } }
export const cancelFocusResume = () => { focusTrack = null }

export const resumeAfterFocusLoss = async() => {
  const track = focusTrack
  if (!track || !settingState.setting['player.isHandleAudioFocus']) return

  // Permanent loss has no matching gain event. Wait for other playback to
  // start and then stay quiet across a brief gap between clips.
  const start = Date.now()
  let lastActive = 0
  while (true) {
    await new Promise<void>(resolve => { BackgroundTimer.setTimeout(resolve, lastActive ? 1000 : 250) })
    const active = await isAndroidAudioActive()
    if (focusTrack !== track || track.id != global.lx.playerTrackId || global.lx.gettingUrlId || global.lx.isPlayedStop) return
    if (Date.now() - start >= 30 * 60 * 1000) return
    if (active) lastActive = Date.now()
    else if (!lastActive && Date.now() - start >= 4000) return
    else if (lastActive && Date.now() - lastActive >= 1500) {
      if (!playerState.isPlay && settingState.setting['player.isHandleAudioFocus']) play()
      return
    }
  }
}

/**
 * 恢复播放
 */
export const play = () => {
  cancelFocusResume()
  if (playerState.playMusicInfo.musicInfo == null) return
  if (qualityFallback) qualityFallback.shouldPlay = true
  const queue = currentQueue()
  if (queue) {
    queue.shouldPlay = true
    if (!queue.stream) {
      cancelFade()
      return
    }
    if (!playerState.isPlay) queue.watch(retryIkunSource)
  } else if (isEmpty()) {
    cancelFade()
    if (createGettingUrlId(playerState.playMusicInfo.musicInfo) != global.lx.gettingUrlId) setMusicUrl(playerState.playMusicInfo.musicInfo)
    return
  }
  void fadeInPlayback()
}

/**
 * 暂停播放
 */
export const pause = async() => {
  cancelFocusResume()
  cancelAutoplay()
  if (qualityFallback) qualityFallback.shouldPlay = false
  if (activeQueue) {
    activeQueue.shouldPlay = false
    activeQueue.clearTimer()
  }
  await fadeOutThen(setPause)
}

/**
 * 停止播放
 */
export const stop = async() => {
  cancelFocusResume()
  cancelAutoplay()
  if (isStoppingAfterCurrentTrack()) cancelTimeoutExit()
  cancelFade()
  clearDelayNextTimeout()
  cancelQueues()
  qualityFallback = null
  await setStop()
  setTimeout(() => {
    global.app_event.stop()
  })
}

/**
 * 播放、暂停播放切换
 */
export const togglePlay = () => {
  if (global.lx.isPlayedStop) cancelTimeoutExit()
  if (getPlaybackIntent()) {
    void pause()
  } else {
    play()
  }
}

/**
 * 收藏当前播放的歌曲
 */
export const collectMusic = () => {
  if (!playerState.playMusicInfo.musicInfo) return
  void addListMusics(LIST_IDS.LOVE, [
    'progress' in playerState.playMusicInfo.musicInfo
      ? playerState.playMusicInfo.musicInfo.metadata.musicInfo
      : playerState.playMusicInfo.musicInfo,
  ], settingState.setting['list.addMusicLocationType'])
}

/**
 * 取消收藏当前播放的歌曲
 */
export const uncollectMusic = () => {
  if (!playerState.playMusicInfo.musicInfo) return
  void removeListMusics(LIST_IDS.LOVE, [
    'progress' in playerState.playMusicInfo.musicInfo
      ? playerState.playMusicInfo.musicInfo.metadata.musicInfo.id
      : playerState.playMusicInfo.musicInfo.id,
  ])
}

/**
 * 不喜欢当前播放的歌曲
 */
export const dislikeMusic = async() => {
  if (!playerState.playMusicInfo.musicInfo) return
  const minfo = 'progress' in playerState.playMusicInfo.musicInfo ? playerState.playMusicInfo.musicInfo.metadata.musicInfo : playerState.playMusicInfo.musicInfo
  await addDislikeInfo([{ name: minfo.name, singer: minfo.singer }])
  await playNext(true)
}

