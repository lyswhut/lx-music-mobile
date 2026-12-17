import { initDownloads } from '@/core/music/offline'
import { toast } from '@/utils/tools'
import { initAudioFx } from '@/core/player/audioFx'
import { initListening } from '@/core/player/listening'
import { initRecentTracks } from '@/core/player/recent'
import { initWidgetSync } from '@/core/player/widgetSync'
import commonState from '@/store/common/state'
import initPlayer from './player'
import initPlayInfo from './playInfo'
import initPlayStatus from './playStatus'
import initPlayerEvent from './playerEvent'
import initWatchList from './watchList'
import initPlayProgress from './playProgress'
import initPreloadNextMusic from './preloadNextMusic'
import initLyric from './lyric'

// Home 负责系统同步和导航。先接住启动时车载设备触发的事件，等首页挂载后再转交。
const deferDrivingModeUntilHome = () => {
  let pending = false
  const onDrivingMode = () => { pending = !commonState.componentIds.home }
  const onHomeReady: typeof global.state_event.componentIdsUpdated = ({ home }) => {
    if (!home) return
    global.app_event.off('openDrivingMode', onDrivingMode)
    // Event.emit iterates the live listener list. Removing ourselves here would skip the next listener.
    setImmediate(() => { global.state_event.off('componentIdsUpdated', onHomeReady) })
    if (pending) {
      pending = false
      global.app_event.openDrivingMode()
    }
  }
  global.app_event.on('openDrivingMode', onDrivingMode)
  global.state_event.on('componentIdsUpdated', onHomeReady)
}

export default async(setting: LX.AppSetting) => {
  await initPlayer(setting)
  await initLyric(setting)
  await initDownloads().catch(() => { toast(global.i18n.t('music_index_error')) })
  await initListening().catch(() => { toast(global.i18n.t('stats_error')) })
  await initPlayInfo(setting)
  await initRecentTracks()
  initPlayStatus()
  initPlayerEvent()
  initWatchList()
  initPlayProgress()
  deferDrivingModeUntilHome()
  initAudioFx(setting)
  initWidgetSync()
  initPreloadNextMusic()
}
