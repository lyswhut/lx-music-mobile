import { useSyncExternalStore } from 'react'
import { getPlayInfo } from '@/utils/data'
import { getListMusics } from '@/core/list'
import { playList } from '@/core/player/player'
import { setCoverAccentColor } from '@/core/theme'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { extractArtworkAccent } from '@/utils/nativeModules/utils'
import { toMD5 } from '@/utils/tools'

let sessionActive = false
let restoring = false
const listeners = new Set<() => void>()
const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

export const usePlayBarSessionActive = (): boolean => useSyncExternalStore(subscribe, () => sessionActive)

export const markPlayBarSessionActive = () => {
  if (restoring || sessionActive) return
  sessionActive = true
  listeners.forEach(notify => { notify() })
}

const syncPlayState = (isPlay: boolean) => {
  if (isPlay) markPlayBarSessionActive()
}

const coverTints = ['#C46F80', '#B67B56', '#B5954D', '#51987D', '#558DA6', '#717EC0', '#9974AF', '#B77299']
const initCoverAccent = () => {
  let lastPic: LX.Player.MusicInfo['pic']
  let request = 0
  let fallbackTimer: ReturnType<typeof setTimeout> | undefined
  const sync = () => {
    const pic = settingState.setting['theme.accent'] == 'cover' ? playerState.musicInfo.pic : null
    if (pic == lastPic) return
    lastPic = pic
    const id = ++request
    clearTimeout(fallbackTimer)
    if (!pic) {
      setCoverAccentColor(null)
      return
    }

    // 缓存命中时直接切到真实主色，慢请求才显示备用色，避免连续闪色。
    const fallback = coverTints[parseInt(toMD5(pic).slice(0, 2), 16) % coverTints.length]
    fallbackTimer = setTimeout(() => { setCoverAccentColor(fallback) }, 120)
    const apply = (color: string | null) => {
      if (id != request) return
      clearTimeout(fallbackTimer)
      setCoverAccentColor(color ?? fallback)
    }
    void extractArtworkAccent(pic).then(apply, () => { apply(null) })
  }
  global.state_event.on('playerMusicInfoChanged', sync)
  global.state_event.on('configUpdated', keys => {
    if (keys.includes('theme.accent')) sync()
  })
  sync()
}

export default async(_setting: LX.AppSetting) => {
  initCoverAccent()
  global.app_event.on('play', markPlayBarSessionActive)
  global.app_event.on('playerPlaying', markPlayBarSessionActive)
  global.app_event.on('musicToggled', markPlayBarSessionActive)
  global.state_event.on('playStateChanged', syncPlayState)
  syncPlayState(playerState.isPlay)

  const info = await getPlayInfo()
  global.lx.restorePlayInfo = null
  if (!info?.listId || info.index < 0) return

  const list = await getListMusics(info.listId)
  if (!list[info.index]) return
  global.lx.restorePlayInfo = info

  restoring = true
  try {
    await playList(info.listId, info.index)
  } finally {
    // Event.emit 通过 setImmediate 分发，等恢复曲目触发的 musicToggled 处理完。
    await new Promise<void>(resolve => { setImmediate(resolve) })
    restoring = false
    syncPlayState(playerState.isPlay)
  }


  // if (!info.list || !info.list[info.index]) {
  //   const info2 = { ...info }
  //   if (info2.list) {
  //     info2.music = info2.list[info2.index]?.name
  //     info2.list = info2.list.length
  //   }
  //   toast('恢复播放数据失败，请去错误日志查看', 'long')
  //   log.warn('Restore Play Info failed: ', JSON.stringify(info2, null, 2))

  //   return
  // }

  // let setting = store.getState().common.setting
  // global.restorePlayInfo = {
  //   info,
  //   startupAutoPlay: setting.startupAutoPlay,
  // }

  // store.dispatch(playerAction.setList({
  //   list: {
  //     list: info.list,
  //     id: info.listId,
  //   },
  //   index: info.index,
  // }))
}
