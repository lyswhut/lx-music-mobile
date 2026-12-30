import playerState from '@/store/player/state'
import playerActions from '@/store/player/action'
import { LIST_IDS } from '@/config/constant'
import { getListMusicSync } from '@/utils/listManage'
import { arrPushByPosition } from '@/utils/common'

export const getSong = (track: LX.Player.PlayMusic) => 'progress' in track ? track.metadata.musicInfo : track

// The source playlist is still used for favourites, history and restoring playback.
// An explicit queue edit changes only the order of this playback session.
export const getQueueTracks = (listId: string | null) => {
  if (playerState.queueTracks && listId == playerState.playInfo.playerListId) return playerState.queueTracks
  return getListMusicSync(listId)
}

export const getQueueIndex = (tracks: LX.Music.MusicInfo[]) => {
  const current = playerState.playMusicInfo.musicInfo
  return current ? tracks.findIndex(song => song.id == getSong(current).id) : -1
}

// The player also uses the requested run for priority over shuffle and repeat.
// Its entries always match the consecutive rows immediately below the playing song.
export const setQueueTracks = (tracks: LX.Music.MusicInfo[], next: LX.Player.PlayMusicInfo[]) => {
  if (!playerState.playInfo.playerListId) playerActions.setPlayListId(LIST_IDS.TEMP)
  playerState.queueTracks = tracks
  playerActions.updatePlayIndex(playerState.playInfo.playIndex, getQueueIndex(tracks))
  playerActions.setTempPlayList(next)
}

export const enqueueTracks = (entries: LX.Player.TempPlayListItem[]) => {
  const current = playerState.playMusicInfo.musicInfo
  const currentSong = current && getSong(current)
  const tracks = getQueueTracks(playerState.playInfo.playerListId)
  const first = entries.filter(item => item.isTop)
  const last = entries.filter(item => !item.isTop)
  const requests = [...first, ...playerState.tempPlayList, ...last]
  const ids = new Set<string>()
  const next: LX.Player.PlayMusicInfo[] = []
  for (const entry of requests) {
    const id = getSong(entry.musicInfo).id
    if (id == currentSong?.id || ids.has(id)) continue
    ids.add(id)
    next.push({ musicInfo: entry.musicInfo, listId: entry.listId!, isTempPlay: true })
  }
  const queue = tracks.filter(song => !ids.has(song.id))
  let index = getQueueIndex(queue)
  if (currentSong && index == -1) {
    index = Math.min(playerState.playInfo.playerPlayIndex + 1, queue.length)
    queue.splice(index, 0, currentSong)
  }
  arrPushByPosition(queue, next.map(entry => getSong(entry.musicInfo)), index + 1)
  setQueueTracks(queue, next)
}

export const editQueue = (from: number, to: number | null) => {
  const tracks = [...getQueueTracks(playerState.playInfo.playerListId)]
  const [moved] = tracks.splice(from, 1)
  if (to != null) tracks.splice(to, 0, moved)

  const next = playerState.tempPlayList
  const index = getQueueIndex(tracks)
  const requested = new Map(next.map(entry => [getSong(entry.musicInfo).id, entry]))
  const pending = tracks.slice(index + 1).filter(song => requested.has(song.id))
  // Moving a row out of Up Next puts it back in normal playback order.
  const run: LX.Player.PlayMusicInfo[] = []
  for (const song of pending) {
    if (song !== tracks[index + 1 + run.length]) break
    run.push(requested.get(song.id)!)
  }
  setQueueTracks(tracks, run)
}
