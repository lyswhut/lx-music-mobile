import { forwardRef, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { Icon } from '@/components/common/Icon'
import { useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import Loading from '@/components/common/Loading'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS, MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { downloadSongs } from '@/core/music/offline'
import { usePlaylistCover } from '@/core/playlistCover'
import { playList } from '@/core/player/player'
import { useI18n } from '@/lang'
import { useActiveListId, useListFetching, useMusicList, useMyList } from '@/store/list/hook'
import listState from '@/store/list/state'
import { usePlayMusicInfo } from '@/store/player/hook'
import { getRandom } from '@/utils/common'
import { useHorizontalMode } from '@/utils/hooks'
import { toast } from '@/utils/tools'
import ListNameEdit, { type ListNameEditType } from '../MyList/ListNameEdit'

export interface ActiveListProps {
  onShowSearchBar: () => void
  onScrollToTop: () => void
}
export interface ActiveListType {
  setVisibleBar: (visible: boolean) => void
}

const Actions = ({ id, tracks }: { id: string, tracks: LX.List.ListMusics }) => {
  const t = useI18n()
  const { accent, primaryText, surface, radii } = useGlassColors()
  const { listId } = usePlayMusicInfo()
  const onlineTracks = useMemo(() => tracks.filter(track => track.source != 'local'), [tracks])
  const pill = [styles.pill, { borderRadius: radii.pill, backgroundColor: surface }]
  const shuffle = () => {
    updateSetting({ 'player.togglePlayMethod': MUSIC_TOGGLE_MODE.random })
    void playList(id, getRandom(0, tracks.length))
  }
  const download = () => {
    void downloadSongs(onlineTracks)
    toast(t('songlist_offline_started', { count: onlineTracks.length }))
  }

  return (
    <View style={styles.actions}>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_all')} style={styles.main}
        contentStyle={[pill, { backgroundColor: accent }]} onPress={() => { void playList(id, 0) }}>
        <MaterialIcons name="play-arrow" size={21} color={primaryText} />
        <Text numberOfLines={1} adjustsFontSizeToFit size={15} color={primaryText} style={styles.label}>{t('play_all')}</Text>
      </SpringPressable>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_shuffle')} style={styles.main}
        contentStyle={pill} onPress={shuffle}>
        <Icon name="list-random" rawSize={16} color={accent} />
        <Text numberOfLines={1} adjustsFontSizeToFit size={15} color={accent} style={styles.label}>{t('play_shuffle')}</Text>
      </SpringPressable>
      {listId == id && <SpringPressable accessibilityRole="button" accessibilityLabel={t('locate_current')}
        contentStyle={[pill, styles.compact]} onPress={() => { global.app_event.jumpListPosition() }}>
        <MaterialIcons name="explore" size={19} color={accent} />
      </SpringPressable>}
      {onlineTracks.length > 0 && <SpringPressable accessibilityRole="button" accessibilityLabel={t('offline_download_all')}
        contentStyle={[pill, styles.compact]} onPress={download}>
        <MaterialIcons name="download-for-offline" size={21} color={accent} />
      </SpringPressable>}
    </View>
  )
}

export default forwardRef<ActiveListType, ActiveListProps>(({ onShowSearchBar, onScrollToTop }, ref) => {
  const t = useI18n()
  const { theme, radii } = useGlassColors()
  const wide = useHorizontalMode()
  const id = useActiveListId()
  const fetching = useListFetching(id)
  const [love, ...playlists] = useMyList()
  const current = playlists.find(list => list.id == id)
  const tracks = useMusicList(id)
  const { art } = usePlaylistCover(id, tracks[0])
  const editor = useRef<ListNameEditType>(null)
  const [visible, setVisible] = useState(true)
  const title = id == LIST_IDS.TEMP ? listState.tempListMeta.name ?? t('list_name_temp') : current?.name ?? love.name

  useImperativeHandle(ref, () => ({ setVisibleBar: setVisible }), [])

  return (
    <>
      <View pointerEvents={visible ? 'auto' : 'none'} style={[styles.wrap, !visible && styles.hidden]}>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('library_more')} style={styles.main}
          contentStyle={styles.selector} onPress={() => { global.app_event.changeLoveListVisible(true) }} onLongPress={onScrollToTop}>
          <Image url={art} style={[styles.art, wide && styles.small, { borderRadius: radii.art }]} />
          <View style={styles.main}>
            <View style={styles.line}>
              <Text numberOfLines={1} size={19} style={styles.title}>{title}</Text>
              {fetching ? <Loading color={theme['c-primary']} /> : <MaterialIcons name="keyboard-arrow-down" size={18} color={theme['c-600']} />}
            </View>
            <Text size={13} numberOfLines={1} color={theme['c-650']}>{t('library_count', { n: tracks.length })}</Text>
          </View>
        </SpringPressable>
        {current && <SpringPressable accessibilityRole="button" accessibilityLabel={t('library_edit')} contentStyle={styles.action}
          onPress={() => { editor.current?.show(current) }}>
          <MaterialIcons name="edit" size={19} color={theme['c-primary']} />
        </SpringPressable>}
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('nav_search')} contentStyle={styles.action} onPress={onShowSearchBar}>
          <MaterialIcons name="search" size={23} color={theme['c-primary']} />
        </SpringPressable>
        <ListNameEdit ref={editor} />
      </View>
      {visible && tracks.length > 0 && <Actions id={id} tracks={tracks} />}
    </>
  )
})

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 15, paddingTop: 6, paddingBottom: 12 },
  main: { flex: 1, minWidth: 0, gap: 4 },
  hidden: { opacity: 0 },
  selector: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  art: { width: 62, height: 62 },
  small: { width: 44, height: 44 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  title: { fontWeight: '700', flexShrink: 1 },
  action: { width: 42, height: 48, alignItems: 'center', justifyContent: 'center' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 20, paddingBottom: 8 },
  pill: { height: 40, paddingHorizontal: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontWeight: '600', flexShrink: 1 },
  compact: { width: 40 },
})
