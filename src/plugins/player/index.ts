import { Platform } from 'react-native'
import TrackPlayer, { IOSCategory, IOSCategoryMode, IOSCategoryOptions } from 'react-native-track-player'
import { createSetResource, updateOptions, setVolume, setPlaybackRate, migratePlayerCache } from './utils'
import { playMusic } from './playList'

// const listenEvent = () => {
//   TrackPlayer.addEventListener('playback-error', err => {
//     console.log('playback-error', err)
//   })
//   TrackPlayer.addEventListener('playback-state', info => {
//     console.log('playback-state', info)
//   })
//   TrackPlayer.addEventListener('playback-track-changed', info => {
//     console.log('playback-track-changed', info)
//   })
//   TrackPlayer.addEventListener('playback-queue-ended', info => {
//     console.log('playback-queue-ended', info)
//   })
// }

const initial = async({ volume, playRate, cacheSize, isHandleAudioFocus, isEnableAudioOffload }: {
  volume: number
  playRate: number
  cacheSize: number
  isHandleAudioFocus: boolean
  isEnableAudioOffload: boolean
}) => {
  if (global.lx.playerStatus.isIniting || global.lx.playerStatus.isInitialized) return
  global.lx.playerStatus.isIniting = true
  console.log('Cache Size', cacheSize * 1024)
  await migratePlayerCache()
  await TrackPlayer.setupPlayer({
    ...(Platform.OS == 'ios' ? {
      iosCategory: IOSCategory.Playback,
      iosCategoryMode: IOSCategoryMode.Default,
      iosCategoryOptions: [IOSCategoryOptions.AllowBluetooth, IOSCategoryOptions.AllowBluetoothA2DP, IOSCategoryOptions.AllowAirPlay],
    } : {
      maxCacheSize: cacheSize * 1024,
      maxBuffer: 1000,
      handleAudioFocus: isHandleAudioFocus,
      audioOffload: isEnableAudioOffload,
    }),
    waitForBuffer: true,
    autoUpdateMetadata: false,
  })
  global.lx.playerStatus.isInitialized = true
  global.lx.playerStatus.isIniting = false
  await updateOptions()
  await setVolume(volume)
  await setPlaybackRate(playRate)
  // listenEvent()
}


const isInitialized = () => global.lx.playerStatus.isInitialized


export {
  initial,
  isInitialized,
  setVolume,
  setPlaybackRate,
}

export const setResource = createSetResource(playMusic)
export { useBufferProgress } from './hook'
export { updateMetaData, initTrackInfo } from './playList'
export {
  setPause,
  setPlay,
  setCurrentTime,
  getDuration,
  setStop,
  resetPlay,
  getPosition,
  getBufferedPosition,
  onStateChange,
  isEmpty,
} from './utils'
