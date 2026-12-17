import { useMemo } from 'react'
import { LIST_IDS } from '@/config/constant'
import { addListMusics, createUserList, removeUserList } from '@/core/list'
import { useListening, type ListeningRecord } from '@/core/player/listening'
import { type Message } from '@/lang'
import { useMusicList } from '@/store/list/hook'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'

export type SmartPlaylistId = 'frequent_unfavorited' | 'stale_favorites_60d' | 'late_night_loop' | 'monthly_discoveries' | 'frequently_skipped'

export interface SmartPlaylistSummary {
  id: SmartPlaylistId
  titleKey: string
  descKey: string
  icon: string
  tint: string
  tracks: LX.Music.MusicInfo[]
}

const playlist = (id: SmartPlaylistId, titleKey: keyof Message, icon: string, tint: string, tracks: LX.Music.MusicInfo[]): SmartPlaylistSummary =>
  ({ id, titleKey, descKey: titleKey + '_desc', icon, tint, tracks })

const skipRate = (record: ListeningRecord) => record.skipped / Math.max(1, record.count)

export const useSmartPlaylists = (): SmartPlaylistSummary[] => {
  const history = useListening()
  const favorites = useMusicList(LIST_IDS.LOVE)
  const defaults = useMusicList(LIST_IDS.DEFAULT)

  return useMemo(() => {
    const now = Date.now()
    const loved = new Set(favorites.map(song => song.id))
    const library = new Map([...defaults, ...favorites].map(song => [song.id, song]))
    const track = ({ song }: ListeningRecord) => library.get(song.id) ?? song
    const lastPlay = new Map(history.map(record => [record.song.id, record.lastAt]))
    const lastAt = (song: LX.Music.MusicInfo) => lastPlay.get(song.id) ?? 0

    const frequent = history.filter(({ song, count, ms }) => !loved.has(song.id) && (count >= 3 || ms >= 300000))
      .sort((a, b) => b.count - a.count || b.ms - a.ms).map(track)
    const stale = favorites.filter(song => lastAt(song) <= now - 60 * 86400000)
      .sort((a, b) => lastAt(a) - lastAt(b))
    const night = history.filter(({ hours }) => hours && hours[3] > 0 && (hours[3] >= 180000 || hours[3] == Math.max(...hours)))
      .sort((a, b) => b.hours![3] - a.hours![3]).map(track)
    const discoveries = history.filter(({ firstAt, count, skipped }) =>
      firstAt >= now - 30 * 86400000 && firstAt <= now && count >= 2 && skipped < count)
      .sort((a, b) => b.firstAt - a.firstAt).map(track)
    const skipped = history.filter(record => record.skipped >= 2 && skipRate(record) >= 0.5)
      .sort((a, b) => skipRate(b) - skipRate(a) || b.skipped - a.skipped).map(track)

    return [
      playlist('frequent_unfavorited', 'smart_frequent_unfavorited', 'repeat', '#D95754', frequent),
      playlist('stale_favorites_60d', 'smart_stale_favorites', 'history', '#B47A37', stale),
      playlist('late_night_loop', 'smart_late_night', 'moon', '#7266C6', night),
      playlist('monthly_discoveries', 'smart_monthly_new', 'sparkles', '#278C76', discoveries),
      playlist('frequently_skipped', 'smart_skipped', 'next', '#5276AD', skipped),
    ]
  }, [history, favorites, defaults])
}

export const materializeSmartPlaylist = async(summary: SmartPlaylistSummary, name?: string) => {
  const title = (name ?? '').trim() || global.i18n.t(summary.titleKey as keyof Message)
  const id = `userlist_${Date.now()}`
  await createUserList(listState.userList.length, [{ id, name: title, locationUpdateTime: null }])
  try {
    const count = await addListMusics(id, summary.tracks, settingState.setting['list.addMusicLocationType'])
    return { id, name: title, count }
  } catch (error) {
    await removeUserList([id])
    throw error
  }
}
