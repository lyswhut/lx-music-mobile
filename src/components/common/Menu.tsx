import { useRef, type ReactNode } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, useWindowDimensions, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useTheme } from '@/store/theme/hook'
import { coverUrl } from '@/utils/cover'
import GlassSheet, { type GlassSheetType } from './GlassSheet'
import Image from './Image'
import Text from './Text'

export type Menus = ReadonlyArray<{ action: string, label: string, disabled?: boolean, onLongPress?: () => void }>

export interface MenuProps<M extends Menus> {
  title: ReactNode
  menus: M
  onPress: (menu: M[number]) => void
  activeId?: M[number]['action']
  onHide: () => void
}

const icons: Record<string, string> = {
  play: 'play-arrow',
  lyrics: 'lyrics',
  lyricsOff: 'subtitles-off',
  comment: 'chat-bubble-outline',
  share: 'share',
  playLater: 'playlist-play',
  add: 'playlist-add',
  collect: 'favorite-border',
  download: 'file-download',
  select: 'check-circle-outline',
  move: 'drive-file-move',
  editMetadata: 'edit',
  changePosition: 'swap-vert',
  toggleSource: 'swap-horiz',
  searchSinger: 'search',
  copyName: 'content-copy',
  musicSourceDetail: 'open-in-new',
  removeCache: 'cleaning-services',
  dislike: 'block',
  remove: 'delete-outline',
  new: 'add',
  home: 'home',
  exit: 'exit-to-app',
  rename: 'edit',
  sort: 'sort',
  duplicateMusic: 'content-copy',
  local_file: 'library-music',
  sync: 'sync',
  import: 'file-download',
  export: 'file-upload',
  local: 'folder-open',
  online: 'link',
}

export const SongHeading = ({ song }: { song: LX.Music.MusicInfo }) => {
  const theme = useTheme()
  return (
    <View style={styles.song}>
      <Image url={coverUrl(song.meta.picUrl, 220)} style={styles.cover} />
      <View style={styles.info}>
        <Text accessibilityRole="header" numberOfLines={1} size={17} style={styles.title}>{song.name}</Text>
        <Text numberOfLines={1} size={14} color={theme['c-650']}>{song.singer}</Text>
      </View>
    </View>
  )
}

export default function Menu<M extends Menus>({ title, menus, activeId, onHide, onPress }: MenuProps<M>) {
  const theme = useTheme()
  const sheet = useRef<GlassSheetType>(null)
  const pending = useRef<M[number]>()
  const { width, height } = useWindowDimensions()
  const choices = activeId != null
  const columns = !choices && width > height && width >= 540
  const close = () => {
    onHide()
    // Wait for the modal to release focus before opening another sheet or screen.
    if (pending.current) onPress(pending.current)
  }
  return (
    <GlassSheet title={title} ref={sheet} onClose={close}>
      <ScrollView contentContainerStyle={[styles.list, columns && styles.columns]} keyboardShouldPersistTaps="handled">
        {menus.map(item => {
          if (item.disabled) return null
          const selected = item.action == activeId
          const color = (item.action == 'remove' || item.action == 'exit') ? (theme.isDark ? '#ff6961' : '#dc2638') : theme['c-font']
          return (
            <TouchableOpacity key={item.action}
              accessibilityRole={choices ? 'radio' : 'button'}
              accessibilityState={choices ? { checked: selected } : undefined}
              activeOpacity={0.58}
              onLongPress={item.onLongPress}
              style={[styles.row, columns && styles.half, selected && { backgroundColor: theme['c-primary-alpha-900'] }]}
              onPress={() => {
                if (!selected) pending.current = item
                sheet.current?.dismiss()
              }}>
              {!choices && <MaterialIcons name={icons[item.action]} color={color} size={21} />}
              <View style={[styles.label, { borderColor: theme['c-150'] }]}>
                <Text size={16.5} color={color} style={styles.info}>{item.label}</Text>
                {selected && <MaterialIcons name="check" size={22} color={theme['c-primary']} />}
              </View>
            </TouchableOpacity>
          )
        })}
      </ScrollView>
    </GlassSheet>
  )
}

const styles = StyleSheet.create({
  song: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 12, paddingBottom: 4 },
  cover: { width: 46, height: 46, borderRadius: 8 },
  title: { fontWeight: '700' },
  info: { flex: 1, gap: 2 },
  list: { paddingHorizontal: 10, paddingBottom: 12 },
  columns: { flexDirection: 'row', flexWrap: 'wrap' },
  half: { width: '50%' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 11, borderRadius: 14 },
  label: {
    flex: 1,
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
})
