import { useRef, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import FavoriteButton from '@/components/FavoriteButton'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import Menu, { SongHeading } from '@/components/common/Menu'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import DesktopLyricEnable, { type DesktopLyricEnableType } from '@/components/DesktopLyricEnable'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import { updateSetting } from '@/core/common'
import { downloadLabel, downloadSong } from '@/core/music/offline'
import { useTrackListeningHistory } from '@/core/music/timeMachine'
import { toggleDesktopLyricLock } from '@/core/desktopLyric'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { useSettingValue } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { TYPOGRAPHY } from '@/theme/typography'
import { dateFormat } from '@/utils/common'
import { shareMusic } from '@/utils/tools'
import { TrackAction } from '../../components/Header'
import { type ToolbarProps } from './MoreBtn'

export interface SongActionsProps {
  song: LX.Music.MusicInfo
  listId: string | null
  onToggleSource: () => void
}

interface MinimalActionsProps extends Pick<ToolbarProps, 'panel' | 'onSelect'> {
  song: LX.Music.MusicInfo | null
}

export const MinimalSongActions = ({ song, panel, onSelect }: MinimalActionsProps) => {
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const button = (mode: 'lyrics' | 'queue') => {
    const selected = panel == mode
    return (
      <SpringPressable accessibilityRole="button" accessibilityState={{ selected }}
        accessibilityLabel={t(mode == 'lyrics' ? 'now_lyrics' : 'now_queue')}
        contentStyle={styles.button} scaleTo={0.9}
        onPress={() => { onSelect(mode == 'lyrics' && selected ? 'cover' : mode) }}>
        <AppIcon name={mode} size={22} color={selected ? accent : theme['c-650']} />
      </SpringPressable>
    )
  }

  return (
    <View style={styles.toolbar}>
      {button('lyrics')}
      {song ? <FavoriteButton song={song} /> : <AppIcon name="heart" size={22} color={theme['c-400']} />}
      {button('queue')}
    </View>
  )
}

const searchSinger = async(singer: string) => {
  await Navigation.dismissModal(commonState.componentIds.playDetail!)
  global.app_event.searchKeyword(singer)
}

export const openArtist = async({ singer, source }: LX.Music.MusicInfo) => {
  // The artist screen is pushed on the home stack behind this modal.
  await Navigation.dismissModal(commonState.componentIds.playDetail!)
  global.app_event.openArtistDetail({ name: singer, source: source == 'local' ? undefined : source })
}

export const openComments = () => {
  navigations.pushCommentScreen(commonState.componentIds.playDetail!)
}

const TrackHeading = ({ song }: { song: LX.Music.MusicInfo }) => {
  const history = useTrackListeningHistory(song.id)
  const t = useI18n()
  const { theme, surface } = useGlassColors()
  return (
    <View style={styles.heading}>
      <View style={styles.row}><SongHeading song={song} /></View>
      {history && <View style={[styles.badge, { backgroundColor: surface }]}>
        <AppIcon name="history" size={14} color={theme['c-650']} />
        <Text style={styles.history} color={theme['c-700']} numberOfLines={2}>
          {t('track_history_badge', { date: dateFormat(history.firstAt, 'Y-M-D'), count: history.count })}
        </Text>
      </View>}
    </View>
  )
}

export default ({ song, listId, onToggleSource }: SongActionsProps) => {
  const t = useI18n()
  const [open, setOpen] = useState(false)
  const add = useRef<MusicAddModalType>(null)
  const lyrics = useRef<DesktopLyricEnableType>(null)
  const enabled = useSettingValue('desktopLyric.enable')
  const lock = () => {
    const locked = !settingState.setting['desktopLyric.isLock']
    void toggleDesktopLyricLock(locked).then(() => { updateSetting({ 'desktopLyric.isLock': locked }) })
  }
  return (
    <>
      <TrackAction accessibilityLabel={t('now_actions')} onPress={() => { setOpen(true) }}>
        <AppIcon name="more" size={22} />
      </TrackAction>
      {open && <Menu
        title={<TrackHeading song={song} />}
        menus={[
          { action: 'add', label: t('add_to') },
          { action: 'toggleSource', label: t('quick_toggle_source') },
          { action: 'searchSinger', label: t('search_singer'), disabled: !song.singer.trim() },
          { action: 'comment', label: t('play_detail_comments'), disabled: song.source == 'local' },
          { action: 'download', label: downloadLabel(song.id), disabled: song.source == 'local' },
          ...(Platform.OS == 'android'
            ? [{ action: enabled ? 'lyrics' : 'lyricsOff', label: t('setting_lyric_desktop'), onLongPress: lock }]
            : []),
          { action: 'share', label: t('copy_name') },
        ]}
        onHide={() => { setOpen(false) }}
        onPress={({ action }) => {
          if (action == 'lyrics' || action == 'lyricsOff') {
            lyrics.current?.setEnabled(!enabled)
            return
          }
          switch (action) {
            case 'add':
              add.current?.show({ musicInfo: song, isMove: false, listId: listId ?? '' })
              break
            case 'toggleSource':
              onToggleSource()
              break
            case 'searchSinger':
              void searchSinger(song.singer)
              break
            case 'download':
              downloadSong(song)
              break
            case 'comment':
              openComments()
              break
            case 'share':
              shareMusic(settingState.setting['common.shareType'], settingState.setting['download.fileName'], song)
              break
          }
        }}
      />}
      <MusicAddModal ref={add} />
      {Platform.OS == 'android' && <DesktopLyricEnable ref={lyrics} />}
    </>
  )
}

const styles = StyleSheet.create({
  toolbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', alignSelf: 'center', width: '100%', maxWidth: 236 },
  button: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  heading: { flex: 1, gap: 4 },
  row: { flexDirection: 'row' },
  badge: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 12, paddingHorizontal: 8, paddingVertical: 3 },
  history: { ...TYPOGRAPHY.caption, flexShrink: 1, fontVariant: [...TYPOGRAPHY.tabularNums.fontVariant] },
})
