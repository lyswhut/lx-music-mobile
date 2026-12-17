import { Navigation } from 'react-native-navigation'
import { setNavActiveId } from '@/core/common'
import Event from './Event'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'


// {
//   // sync: {
//   //   send_action_list: 'send_action_list',
//   //   handle_action_list: 'handle_action_list',
//   //   send_sync_list: 'send_sync_list',
//   //   handle_sync_list: 'handle_sync_list',
//   // },
// }

export class AppEvent extends Event {
  // configUpdate() {
  //   this.emit('configUpdate')
  // }

  focus() {
    this.emit('focus')
  }

  /**
   * 我的列表更新
   */
  mylistUpdated(lists: Array<LX.List.MyDefaultListInfo | LX.List.MyLoveListInfo | LX.List.UserListInfo>) {
    this.emit('mylistUpdated', lists)
  }

  /**
   * 我的列表切换
   */
  mylistToggled(id: string) {
    this.emit('listToggled', id)
  }

  /**
   * 音乐信息切换
   */
  musicToggled() {
    this.emit('musicToggled')
  }

  /**
   * 手动改变进度
   * @param progress 进度
   */
  setProgress(progress: number, maxPlayTime?: number) {
    this.emit('setProgress', progress, maxPlayTime)
  }

  /**
   * 设置音量大小
   * @param volume 音量大小
   */
  setVolume(volume: number) {
    this.emit('setVolume', volume)
  }

  /**
   * 设置是否静音
   * @param isMute 是否静音
   */
  setVolumeIsMute(isMute: boolean) {
    this.emit('setVolumeIsMute', isMute)
  }

  // 播放器事件
  play() {
    this.emit('play')
  }

  pause() {
    this.emit('pause')
  }

  stop() {
    this.emit('stop')
  }

  error() {
    this.emit('error')
  }

  // 播放器原始事件
  playerPlaying() {
    this.emit('playerPlaying')
  }

  playerPause() {
    this.emit('playerPause')
  }

  // playerStop() {
  //   this.emit('playerStop')
  // }

  playerEnded() {
    this.emit('playerEnded')
  }

  playerError() {
    this.emit('playerError')
  }

  // playerLoadeddata() {
  //   this.emit('playerLoadeddata')
  // }

  playerLoadstart() {
    this.emit('playerLoadstart')
  }

  // playerCanplay() {
  //   this.emit('playerCanplay')
  // }

  playerEmptied() {
    this.emit('playerEmptied')
  }

  playerWaiting() {
    this.emit('playerWaiting')
  }


  // 更新图片事件
  picUpdated() {
    this.emit('picUpdated')
  }

  // 更新歌词事件
  lyricUpdated() {
    this.emit('lyricUpdated')
  }

  // 更新歌词偏移
  lyricOffsetUpdate() {
    this.emit('lyricOffsetUpdate')
  }

  // 我的列表内歌曲改变事件
  myListMusicUpdate(ids: string[]) {
    if (!ids.length) return
    this.emit('myListMusicUpdate', ids)
  }

  // 下载列表改变事件
  downloadListUpdate() {
    this.emit('downloadListUpdate')
  }

  // 列表里的音乐信息改变事件
  musicInfoUpdate(musicInfo: LX.Music.MusicInfo) {
    this.emit('musicInfoUpdate', musicInfo)
  }

  refreshHome() {
    this.emit('refreshHome')
  }

  showNewReleases() {
    this.emit('showNewReleases')
  }

  searchFromSonglist(info: ListInfoItem) {
    this.emit('searchFromSonglist', info)
  }

  searchKeyword(keyword: string) {
    const trimmed = keyword.trim()
    if (!trimmed) return
    const { home, playDetail, songlistDetail, comment } = commonState.componentIds
    if (comment) void Navigation.pop(comment).catch(() => {})
    if (playDetail) void Navigation.dismissModal(playDetail).catch(() => {})
    if (songlistDetail && home) void Navigation.popToRoot(home).catch(() => {})
    setNavActiveId('nav_search')
    setTimeout(() => {
      this.emit('searchKeyword', trimmed)
    }, 60)
  }

  jumpListPosition() {
    if (commonState.navActiveId == 'nav_love') {
      this.emit('jumpListPosition')
    } else {
      global.lx.jumpMyListPosition = true
      setNavActiveId('nav_love')
      setTimeout(() => {
        this.emit('jumpListPosition')
      }, 200)
    }
  }

  changeLoveListVisible(visible: boolean) {
    this.emit('changeLoveListVisible', visible)
  }

  selectSyncMode(mode: LX.Sync.ModeType) {
    this.emit('selectSyncMode', mode)
  }

  /**
   * 播放器轻量状态胶囊提示（如自动切源、音质切换）
   */
  sourceNotice(notice: { label: string, detail?: string }) {
    this.emit('sourceNotice', notice)
  }

  /**
   * 全局可撤销操作提示条
   */
  showUndoSnackbar(payload: { message: string, undoLabel?: string, duration?: number, onUndo: () => void | Promise<void> }) {
    this.emit('showUndoSnackbar', payload)
  }

  /**
   * 再次点击当前底栏 Tab 触发回顶或刷新
   */
  scrollToTopOrRefresh(tab: string) {
    this.emit('scrollToTopOrRefresh', tab)
  }

  /**
   * 打开独立歌手详情页
   */
  openArtistDetail(params: { name: string, source?: LX.OnlineSource, id?: string, img?: string }) {
    this.emit('openArtistDetail', params)
  }

  /**
   * 打开独立专辑详情页
   */
  openAlbumDetail(params: { name: string, author: string, source: LX.OnlineSource, id: string, img?: string }) {
    this.emit('openAlbumDetail', params)
  }

  /**
   * 打开极简驾驶模式
   */
  openDrivingMode() {
    this.emit('openDrivingMode')
  }

  /**
   * 打开迷你播放条快捷面板
   */
  openMiniQuickPanel() {
    this.emit('openMiniQuickPanel')
  }

  /**
   * 系统快捷入口/磁贴/通知动作转发
   */
  systemShortcutAction(action: 'resume' | 'daily' | 'shuffle_love' | 'search' | 'sleep_timer') {
    this.emit('systemShortcutAction', action)
  }
}


type EventMethods = Omit<EventType, keyof Event>


declare class EventType extends AppEvent {
  on<K extends keyof EventMethods>(event: K, listener: EventMethods[K]): any
  off<K extends keyof EventMethods>(event: K, listener: EventMethods[K]): any
}

export type AppEventTypes = Omit<EventType, keyof Omit<Event, 'on' | 'off'>>
export const createAppEventHub = (): AppEventTypes => {
  return new AppEvent()
}
