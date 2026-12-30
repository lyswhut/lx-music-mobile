import { type AccessibilityActionEvent } from 'react-native'
import { useFavorite } from '@/components/FavoriteButton'
import { openPeekPreview, type PeekPreviewTarget } from '@/components/common/PeekPreviewModal'
import { LIST_IDS } from '@/config/constant'
import { addListMusics, removeListMusics, setTempList } from '@/core/list'
import { playListById, playNext } from '@/core/player/player'
import { addTempPlayList } from '@/core/player/tempPlayList'
import { artists } from '@/core/search/catalog'
import { useI18n } from '@/lang'
import settingState from '@/store/setting/state'
import { haptic } from '@/utils/haptics'
import { confirmDialog, openUrl, shareMusic, toast } from '@/utils/tools'
import { addDislikeInfo, hasDislike } from '@/core/dislikeList'
import playerState from '@/store/player/state'
import musicSdk from '@/utils/musicSdk'
import { toOldMusicInfo } from '@/utils'
import { clearMusicUrlByMusic } from '@/utils/data'

export const handlePlay = (song: LX.Music.MusicInfoOnline, tracks = [song]) => {
  void setTempList('search', [...tracks]).then(async() => {
    await playListById(LIST_IDS.TEMP, song.id)
  }).catch(() => { toast(global.i18n.t('load_failed')) })
}
export const handlePlayLater = (songs: LX.Music.MusicInfoOnline[], position: 'next' | 'end' = 'end') => {
  addTempPlayList(songs.map(musicInfo => ({ listId: '', musicInfo, isTop: position == 'next' })))
}

export const useTrackActions = (song: LX.Music.MusicInfo, { playNext, add, select, remove, more }: {
  playNext: () => void
  add: () => void
  select?: () => void
  remove?: () => void
  more?: () => void
}) => {
  const t = useI18n()
  const favorite = useFavorite(song.id)
  const toggleFavorite = async() => {
    try {
      if (favorite) await removeListMusics(LIST_IDS.LOVE, [song.id])
      else await addListMusics(LIST_IDS.LOVE, [song], settingState.setting['list.addMusicLocationType'])
    } catch {
      toast(t('library_save_error'))
      return
    }
    haptic.tick()
    toast(`${t(favorite ? 'swipe_unfavorite' : 'collect_success')} · ${song.name}`)
  }
  const actions: NonNullable<PeekPreviewTarget['actions']> = [
    { id: 'playNext', label: t('a11y_action_play_next'), icon: 'next', onPress: playNext },
    { id: 'toggleFavorite', label: t(favorite ? 'swipe_unfavorite' : 'swipe_favorite'), icon: favorite ? 'heart-filled' : 'heart', onPress: () => { void toggleFavorite() } },
  ]
  const [artist] = artists(song)
  if (artist) {
    const viewArtist = () => { global.app_event.openArtistDetail({ name: artist, source: song.source == 'local' ? undefined : song.source }) }
    actions.push({ id: 'viewArtist', label: t('peek_view_artist'), icon: 'artist', onPress: viewArtist })
  }
  actions.push({ id: 'addToPlaylist', label: t('add_to'), icon: 'plus', onPress: add })
  if (select) actions.push({ id: 'select', label: t('list_selection_start'), icon: 'check-circle', onPress: select })
  if (remove) actions.push({ id: 'remove', label: t('a11y_action_remove'), icon: 'minus', danger: true, onPress: remove })
  if (more) actions.push({ id: 'more', label: t('list_selection_more'), icon: 'more', onPress: more })

  return {
    favorite,
    toggleFavorite,
    preview: () => { openPeekPreview({ kind: 'track', song, actions }) },
    accessibilityActions: actions.map(({ id, label }) => ({ name: id, label })),
    onAccessibilityAction: ({ nativeEvent }: AccessibilityActionEvent) => {
      actions.find(action => action.id == nativeEvent.actionName)?.onPress()
    },
  }
}


export const handleShare = (musicInfo: LX.Music.MusicInfoOnline) => {
  shareMusic(settingState.setting['common.shareType'], settingState.setting['download.fileName'], musicInfo)
}

export const handleShowMusicSourceDetail = async(minfo: LX.Music.MusicInfoOnline) => {
  const url = musicSdk[minfo.source as LX.OnlineSource]?.getMusicDetailPageUrl(toOldMusicInfo(minfo))
  if (!url) return
  void openUrl(url)
}

export const clearMusicUrl = async(musicInfo: LX.Music.MusicInfoOnline) => {
  try {
    await clearMusicUrlByMusic(musicInfo)
  } catch (error) {
    toast(global.i18n.t('list_remove_cache_fail_tip', { msg: (error as Error).message }))
    return
  }
  toast(global.i18n.t('list_remove_cache_success_tip'))
}

export const handleDislikeMusic = async(musicInfo: LX.Music.MusicInfoOnline) => {
  const confirm = await confirmDialog({
    message: musicInfo.singer ? global.i18n.t('lists_dislike_music_singer_tip', { name: musicInfo.name, singer: musicInfo.singer }) : global.i18n.t('lists_dislike_music_tip', { name: musicInfo.name }),
    cancelButtonText: global.i18n.t('cancel_button_text_2'),
    confirmButtonText: global.i18n.t('confirm_button_text'),
    bgClose: false,
  })
  if (!confirm) return
  await addDislikeInfo([{ name: musicInfo.name, singer: musicInfo.singer }])
  toast(global.i18n.t('lists_dislike_music_add_tip'))
  if (hasDislike(playerState.playMusicInfo.musicInfo)) {
    void playNext(true)
  }
}

