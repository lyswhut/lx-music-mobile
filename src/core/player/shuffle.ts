import { LIST_IDS } from '@/config/constant'
import { getAllKeys, getData, removeData, saveData } from '@/plugins/storage'
import { hasDislike } from '@/store/dislikeList/action'
import { event as dislikeEvent } from '@/store/dislikeList/event'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { allMusicList, getListMusicSync } from '@/utils/listManage'
import { ShuffleQueue, type ShuffleSnapshot } from './shuffleQueue'

const prefix = '@shuffle_v1/'
const queues = new Map<string, ShuffleQueue>()
const dirty = new Set<string>()
const listeners = new Set<(id: string) => void>()
export const isShuffle = () => settingState.setting['player.togglePlayMethod'] == 'shuffle'

export const subscribeShuffle = (listener: (id: string) => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const notify = (id: string) => {
  for (const listener of listeners) listener(id)
}

// Serialize writes per list and coalesce rapid skips. Never write into the song data.
const writes = new Map<string, Promise<void>>()
const persist = (id: string) => {
  if (id == LIST_IDS.TEMP || id == LIST_IDS.DOWNLOAD) return
  const previous = writes.get(id) ?? Promise.resolve()
  const task = previous.then(async() => {
    if (writes.get(id) !== task) return
    const queue = queues.get(id)
    if (queue) await saveData(prefix + id, queue.snapshot())
    else await removeData(prefix + id)
  }).catch(err => { console.warn('Save shuffle progress', err) }).finally(() => {
    if (writes.get(id) === task) writes.delete(id)
  })
  writes.set(id, task)
}

const getQueue = (id: string) => {
  let queue = queues.get(id)
  if (!queue || dirty.has(id)) {
    if (!queue) {
      queue = new ShuffleQueue()
      queues.set(id, queue)
    }
    const songs = getListMusicSync(id)
    queue.sync(new Set(songs.map(m => m.id)), new Set(songs.filter(m => !hasDislike(m)).map(m => m.id)))
    dirty.delete(id)
  }
  return queue
}

const changed = (id: string) => {
  persist(id)
  notify(id)
}

export const shuffleProgress = (id: string) => getQueue(id).progress

export const resetShuffle = (id: string) => {
  const info = playerState.playMusicInfo
  const current = !info.isTempPlay && info.listId == id ? info.musicInfo?.id : null
  getQueue(id).reset(current)
  changed(id)
}

export const selectShuffle = () => {
  if (!isShuffle()) return
  const { listId, musicInfo, isTempPlay } = playerState.playMusicInfo
  if (!listId || !musicInfo || isTempPlay) return
  const queue = getQueue(listId)
  queue.select(musicInfo.id)
  if (!global.lx.restorePlayInfo) {
    queue.setFailed(musicInfo.id, false)
    queue.setSkipped(musicInfo.id, false)
  }
  changed(listId)
}

export const finishShuffle = (reason: 'skip' | 'failure') => {
  if (!isShuffle()) return
  const { listId, musicInfo, isTempPlay } = playerState.playMusicInfo
  if (!listId || !musicInfo || isTempPlay) return
  const queue = getQueue(listId)
  if (reason == 'failure' ? queue.setFailed(musicInfo.id, true) : queue.setSkipped(musicInfo.id, true)) changed(listId)
}

export const shuffleTrack = (listId: string, action: 'peek' | 'next' | 'previous'): LX.Player.PlayMusicInfo | null => {
  const queue = getQueue(listId)
  const id = action == 'previous' ? queue.previous() : queue.next(action == 'next')
  const musicInfo = id && getListMusicSync(listId).find(m => m.id == id)
  return musicInfo ? { listId, musicInfo, isTempPlay: false } : null
}

export const initShuffle = async() => {
  const keys = await getAllKeys().catch(() => [] as string[])
  for (const key of keys) {
    if (!key.startsWith(prefix)) continue
    const data = await getData<ShuffleSnapshot>(key).catch(() => null)
    if (!data) continue
    const id = key.slice(prefix.length)
    if (!id) continue
    queues.set(id, new ShuffleQueue(data))
    dirty.add(id)
  }
  global.state_event.on('configUpdated', keys => {
    if (keys.includes('player.togglePlayMethod')) selectShuffle()
  })
  global.state_event.on('mylistUpdated', lists => {
    const keep = new Set<string>(lists.map(l => l.id))
    for (const id of queues.keys()) {
      if (id == LIST_IDS.TEMP || id == LIST_IDS.DOWNLOAD || keep.has(id)) continue
      queues.delete(id)
      dirty.delete(id)
      persist(id)
    }
  })
  const refresh = (ids: string[]) => {
    for (const id of ids) {
      if (!queues.has(id)) continue
      dirty.add(id)
      if (allMusicList.has(id)) {
        getQueue(id)
        changed(id)
      }
    }
  }
  global.app_event.on('myListMusicUpdate', refresh)
  dislikeEvent.on('dislike_changed', () => { refresh([...queues.keys()]) })
}
