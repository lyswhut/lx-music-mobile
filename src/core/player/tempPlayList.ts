import playerActions from '@/store/player/action'
import playerState from '@/store/player/state'
import { playNext } from './player'
import { enqueueTracks } from './queue'

export const addTempPlayList = (list: LX.Player.TempPlayListItem[]) => {
  enqueueTracks(list)
  if (!playerState.playMusicInfo.musicInfo && playerState.tempPlayList.length) void playNext()
}

export const removeTempPlayList = (index: number) => {
  playerActions.removeTempPlayList(index)
}

export const clearTempPlayeList = () => {
  playerActions.clearTempPlayeList()
}
