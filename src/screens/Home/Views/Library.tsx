import { useEffect, useRef, useState, type ReactNode } from 'react'
import { FlatList, Image, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useDockInset } from '@/components/BottomDock'
import PlaylistImportSheet from '@/components/PlaylistImportSheet'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import GlassTabs from '@/components/common/GlassTabs'
import HorizontalRail from '@/components/common/HorizontalRail'
import PlaylistCover from '@/components/common/PlaylistCover'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { setNavActiveId, updateSetting } from '@/core/common'
import { setActiveList } from '@/core/list'
import { useDownloadedSongs, useDownloads } from '@/core/music/offline'
import { listeningTime } from '@/core/music/rankings'
import { useSmartPlaylists, type SmartPlaylistId } from '@/core/music/smartPlaylists'
import { togglePinPlaylist, usePinnedPlaylists } from '@/core/pinnedPlaylists'
import { useLiveListening } from '@/core/player/listening'
import { useRecentTracks } from '@/core/player/recent'
import { type Message, useI18n } from '@/lang'
import { useNavActiveId } from '@/store/common/hook'
import { useMusicList, useMyList } from '@/store/list/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useLayout } from '@/utils/hooks'
import { useResponsive } from '@/utils/responsive'
import ListNameEdit, { type ListNameEditType } from './Mylist/MyList/ListNameEdit'
import { handleRemove } from './Mylist/MyList/listAction'
import SmartPlaylistView from './SmartPlaylistView'
import TrackCollection, { RecentCollection } from './TrackCollection'

const gap = 12
const thumbnail = 40
const listCover = 54
const openList = (id: string) => {
  setActiveList(id)
  setNavActiveId('nav_love')
}

const Entry = ({ icon, tint, label, detail, onPress, children }: {
  icon: AppIconName
  tint: string
  label: string
  detail: string | number
  onPress: () => void
  children?: ReactNode
}) => {
  const t = useI18n()
  const { theme, cardBg, divider, radii, specularTop } = useGlassColors()
  const description = typeof detail == 'number' ? t('library_count', { n: detail }) : detail
  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={label + ' ' + description} scaleTo={0.97}
      style={styles.main} contentStyle={[styles.tile, {
        backgroundColor: cardBg, borderColor: divider, borderTopColor: specularTop, borderRadius: radii.card,
      }]}
      onPress={onPress}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={cardFadeImage} fadeDuration={0} resizeMode="stretch"
          style={[styles.cornerLight, { tintColor: tint, opacity: theme.isDark ? 0.38 : 0.26 }]} />
      </View>
      <View style={styles.tileTop}>
        <View>
          {children}
          {children && <View style={[styles.frame, { borderColor: divider, borderRadius: 10 }]} />}
          <View style={children ? styles.badge : [styles.statsIcon, { backgroundColor: tint + '20' }]}>
            {children && <Glass variant="chip" radius={12} />}
            <AppIcon name={icon} filled={icon == 'heart'} size={children ? 15 : 24} color={tint} />
          </View>
        </View>
        <Text numberOfLines={1} adjustsFontSizeToFit size={24} style={styles.value}>
          {detail}
          {typeof detail == 'number' && <Text size={12} color={theme['c-700']} style={styles.unit}> {t('stats__track_unit')}</Text>}
        </Text>
      </View>
      <View style={styles.caption}>
        <Text numberOfLines={1} adjustsFontSizeToFit size={16} style={styles.label}>{label}</Text>
        <AppIcon name="chevron-right" size={18} color={theme['c-500']} />
      </View>
    </SpringPressable>
  )
}

const DownloadsEntry = ({ onPress }: { onPress: () => void }) => {
  const t = useI18n()
  const { songs, pending, progress, failedSongs } = useDownloads()
  return (
    <Entry icon={pending ? 'download' : failedSongs.length ? 'warning' : 'offline'} tint="#458BE0"
      label={t('music_saved')} detail={pending ? `${progress}%` : songs.length} onPress={onPress}>
      <PlaylistCover listId="" tracks={songs} size={thumbnail} />
    </Entry>
  )
}

const StatisticsEntry = ({ visible }: { visible: boolean }) => {
  const t = useI18n()
  const active = useNavActiveId() == 'nav_library'
  const history = useLiveListening(active && visible)
  const total = history.reduce((sum, record) => sum + record.ms, 0)
  return <Entry icon="equalizer" tint="#9573DE" label={t('nav_stats')} detail={listeningTime(total)} onPress={() => { setNavActiveId('nav_stats') }} />
}

const PlaylistRow = ({ list, pinned, grid, width, onMenu }: {
  list: LX.List.UserListInfo
  pinned: boolean
  grid: boolean
  width: number
  onMenu: () => void
}) => {
  const tracks = useMusicList(list.id)
  const { theme, accent, divider, innerRim, hairline } = useGlassColors()
  const t = useI18n()
  const count = t('library_count', { n: tracks.length })
  const radius = grid ? 18 : 12
  return (
    <View style={[grid ? styles.gridItem : styles.row, { width }]}>
      <SpringPressable accessibilityRole="button" accessibilityLabel={[list.name, count, pinned && t('library_pinned')].filter(Boolean).join(' ')}
        scaleTo={0.98} style={!grid && styles.main} contentStyle={grid ? styles.gridContent : [styles.row, styles.playlistLine]}
        onPress={() => { openList(list.id) }} onLongPress={onMenu}>
        <View>
          <PlaylistCover listId={list.id} tracks={tracks} size={grid ? width : listCover} radius={radius} />
          <View pointerEvents="none" style={[styles.frame, { borderRadius: radius, borderColor: hairline, borderTopColor: innerRim }]} />
        </View>
        <View style={grid ? styles.gridText : styles.text}>
          <Text numberOfLines={1} size={grid ? 16 : 17} style={styles.name}>{list.name}</Text>
          <View style={styles.count}>
            {pinned && <View style={[styles.pinned, { backgroundColor: theme['c-primary-alpha-900'] }]}>
              <AppIcon name="pin" filled size={12} color={accent} style={styles.pin} />
            </View>}
            <Text numberOfLines={1} size={13} color={theme['c-650']} style={styles.number}>{count}</Text>
          </View>
        </View>
      </SpringPressable>
      {!grid && <View pointerEvents="none" style={[styles.separator, { backgroundColor: divider }]} />}
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('list_selection_more') + ' ' + list.name}
        style={grid ? styles.gridMenu : undefined} contentStyle={styles.button} onPress={onMenu}>
        <AppIcon name="more" size={22} color={theme['c-700']} />
      </SpringPressable>
    </View>
  )
}

export default () => {
  const inset = useDockInset()
  const t = useI18n()
  const { theme, accent, surface, divider } = useGlassColors()
  const view = useSettingValue('library.playlistView')
  const grid = view == 'grid'
  const { contentMaxWidth, gutter, isWide, isTablet, gridColumns } = useResponsive()
  const { width, onLayout } = useLayout()
  const [love, ...playlists] = useMyList()
  const favorites = useMusicList(love.id)
  const pinned = new Set(usePinnedPlaylists())
  playlists.sort((a, b) => Number(pinned.has(b.id)) - Number(pinned.has(a.id)))
  const gridCount = isTablet ? Math.max(4, gridColumns(170, 5, width)) : isWide ? 3 : 2
  const columns = grid ? gridCount : isTablet ? 2 : 1
  const itemWidth = (width - gap * (columns - 1)) / columns
  const rows: LX.List.UserListInfo[][] = []
  for (let i = 0; i < playlists.length; i += columns) rows.push(playlists.slice(i, i + columns))
  const library = useRef<FlatList<LX.List.UserListInfo[]>>(null)
  const smart = useSmartPlaylists()
  const editor = useRef<ListNameEditType>(null)
  const [selected, setSelected] = useState<LX.List.UserListInfo>()
  const [importing, setImporting] = useState(false)
  const [opened, setOpened] = useState<'offline' | 'recent' | SmartPlaylistId>()
  const detail = smart.find(item => item.id == opened)
  const recent = useRecentTracks()
  const songs = useDownloadedSongs()
  const closeMenu = () => { setSelected(undefined) }
  useEffect(() => {
    const scrollToTop = (tab: string) => {
      if (tab != 'nav_love' && tab != 'nav_library') return
      setOpened(undefined)
      library.current?.scrollToOffset({ offset: 0, animated: true })
    }
    global.app_event.on('scrollToTopOrRefresh', scrollToTop)
    return () => { global.app_event.off('scrollToTopOrRefresh', scrollToTop) }
  }, [])

  return (
    <View style={styles.main}>
      <View style={[styles.page, { maxWidth: contentMaxWidth, paddingHorizontal: gutter }]}
        pointerEvents={opened ? 'none' : 'auto'} importantForAccessibility={opened ? 'no-hide-descendants' : 'auto'}>
        <FlatList ref={library} onLayout={onLayout}
          contentContainerStyle={{ paddingTop: 8, paddingBottom: inset + 24 }}
          showsVerticalScrollIndicator={false} data={rows} keyExtractor={row => row[0].id}
          renderItem={({ item }) => !width ? null : (
            <View style={styles.columns}>
              {item.map(list => (
                <PlaylistRow key={list.id} list={list} pinned={pinned.has(list.id)} grid={grid} width={itemWidth}
                  onMenu={() => { setSelected(list) }} />
              ))}
            </View>
          )}
          ListHeaderComponent={<>
            <View style={isTablet ? styles.columns : styles.tiles}>
              <View style={[styles.columns, isTablet && styles.main]}>
                <Entry icon="heart" tint="#DE5972" label={global.i18n.locale == 'zh_cn' ? '我喜欢' : love.name}
                  detail={favorites.length} onPress={() => { openList(love.id) }}>
                  <PlaylistCover listId={love.id} tracks={favorites} size={thumbnail} />
                </Entry>
                <DownloadsEntry onPress={() => { setOpened('offline') }} />
              </View>
              <View style={[styles.columns, isTablet && styles.main]}>
                <Entry icon="history" tint="#CC8D36" label={t('home_recent')} detail={recent.length} onPress={() => { setOpened('recent') }}>
                  <PlaylistCover listId="" tracks={recent.slice(0, 1)} size={thumbnail} />
                </Entry>
                <StatisticsEntry visible={!opened} />
              </View>
            </View>
            <Text accessibilityRole="header" style={styles.smartHeading} size={21}>{t('smart_playlists_title')}</Text>
            <HorizontalRail directionalLockEnabled nestedScrollEnabled contentContainerStyle={[styles.rail, isTablet && styles.wideRail]}>
              {smart.map(item => (
                <SpringPressable key={item.id} accessibilityRole="button" scaleTo={0.97}
                  contentStyle={[styles.smart, {
                    backgroundColor: item.tint + (theme.isDark ? '25' : '10'), borderColor: item.tint + (theme.isDark ? '42' : '24'),
                  }]}
                  onPress={() => { setOpened(item.id) }}>
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                    <Image source={cardFadeImage} resizeMode="stretch" fadeDuration={0} style={[styles.smartLight, { tintColor: item.tint }]} />
                  </View>
                  <View style={[styles.smartIcon, { backgroundColor: item.tint + '20' }]}>
                    <AppIcon name={item.icon as AppIconName} color={item.tint} size={20} />
                  </View>
                  <Text size={15} numberOfLines={1} style={styles.smartText}>{t(item.titleKey as keyof Message)}</Text>
                  <View style={[styles.smartCount, { backgroundColor: item.tint + (theme.isDark ? '38' : '1B') }]}>
                    <Text size={12} numberOfLines={1} style={styles.number} color={theme['c-750']}>{t('library_count', { n: item.tracks.length })}</Text>
                  </View>
                </SpringPressable>
              ))}
            </HorizontalRail>
            <View style={styles.playlistTitle}>
              <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit style={styles.heading} size={23}>{t('nav_love')}</Text>
              <View style={[styles.switcher, { minWidth: isWide ? 184 : '39%', borderColor: divider, backgroundColor: theme['c-primary-alpha-900'] }]}>
                <GlassTabs<LX.AppSetting['library.playlistView']> compact value={view}
                  items={[{ id: 'list', label: t('library_view_list') }, { id: 'grid', label: t('library_view_grid') }]}
                  onChange={next => { updateSetting({ 'library.playlistView': next }) }} />
              </View>
              <SpringPressable accessibilityRole="button" accessibilityLabel={t('playlist_import_title')}
                contentStyle={styles.button} onPress={() => { setImporting(true) }}>
                <AppIcon name="link" size={22} color={theme['c-750']} />
              </SpringPressable>
              <SpringPressable accessibilityRole="button" accessibilityLabel={t('list_create')}
                contentStyle={styles.button} onPress={() => { editor.current?.showCreate(0) }}>
                <View style={[styles.add, { backgroundColor: surface }]}><AppIcon name="plus" size={22} color={accent} /></View>
              </SpringPressable>
            </View>
          </>}
          ListEmptyComponent={<View style={styles.empty}>
            <Text color={theme['c-650']} size={14} style={styles.text}>{t('library_add_tip')}</Text>
            <SpringPressable accessibilityRole="button" contentStyle={styles.search} onPress={() => { setNavActiveId('nav_search') }}>
              <AppIcon name="search" color={accent} size={19} />
              <Text color={accent} style={styles.label}>{t('nav_search')}</Text>
            </SpringPressable>
          </View>}
        />
      </View>
      {selected && <GlassSheet title={selected.name} onClose={closeMenu}>
        <View style={styles.menu}>
          <SpringPressable accessibilityRole="button" contentStyle={styles.menuItem} onPress={() => {
            closeMenu()
            void togglePinPlaylist(selected.id)
          }}>
            <AppIcon name="pin" size={21} color={accent} style={styles.pin} />
            <Text size={16}>{t(pinned.has(selected.id) ? 'library_unpin' : 'library_pin')}</Text>
          </SpringPressable>
          <SpringPressable accessibilityRole="button" contentStyle={styles.menuItem} onPress={() => {
            closeMenu()
            editor.current?.show(selected)
          }}>
            <AppIcon name="edit" size={21} color={accent} />
            <Text size={16}>{t('library_edit')}</Text>
          </SpringPressable>
          <SpringPressable accessibilityRole="button" contentStyle={styles.menuItem} onPress={() => {
            closeMenu()
            handleRemove(selected)
          }}>
            <AppIcon name="trash" size={21} color={theme.isDark ? '#FF8089' : '#B51932'} />
            <Text size={16} color={theme.isDark ? '#FF8089' : '#B51932'}>{t('delete')}</Text>
          </SpringPressable>
        </View>
      </GlassSheet>}
      <PlaylistImportSheet visible={importing} onClose={() => { setImporting(false) }} onImported={({ id }) => { openList(id) }} />
      <ListNameEdit ref={editor} />
      {detail && <SmartPlaylistView summary={detail} onBack={() => { setOpened(undefined) }} onSaved={openList} />}
      {opened == 'offline' && <TrackCollection id="offline" title={t('music_saved')} owner="nav_library" tracks={songs} onBack={() => { setOpened(undefined) }} />}
      {opened == 'recent' && <RecentCollection owner="nav_library" tracks={recent} onBack={() => { setOpened(undefined) }} />}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', alignSelf: 'center' },
  main: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap },
  columns: { flexDirection: 'row', gap },
  tiles: { gap },
  tile: { padding: 13, gap: 15, borderWidth: 0.75, overflow: 'hidden' },
  cornerLight: { position: 'absolute', width: 280, height: 132, top: -38, right: -108, transform: [{ rotate: '-135deg' }] },
  tileTop: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: thumbnail },
  frame: { ...StyleSheet.absoluteFillObject, borderWidth: 0.75 },
  badge: { position: 'absolute', bottom: -4, right: -4, width: 24, height: 24, alignItems: 'center', justifyContent: 'center' },
  statsIcon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  value: { flex: 1, fontWeight: '700', textAlign: 'right', fontVariant: ['tabular-nums'], letterSpacing: -0.6, includeFontPadding: false },
  unit: { fontWeight: '500', letterSpacing: 0 },
  caption: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 2 },
  label: { flexShrink: 1, fontWeight: '600', letterSpacing: -0.2 },
  smartHeading: { fontWeight: '800', letterSpacing: -0.4, marginTop: 22, marginBottom: 12 },
  rail: { gap: 10, paddingVertical: 2 },
  wideRail: { flexGrow: 1, justifyContent: 'space-between' },
  smart: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    padding: 7,
    paddingRight: 12,
    borderRadius: 32,
    minHeight: 52,
    borderWidth: 0.75,
    overflow: 'hidden',
  },
  smartLight: { position: 'absolute', width: 154, height: 92, left: -56, top: -34, opacity: 0.2, transform: [{ rotate: '125deg' }] },
  smartIcon: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  smartText: { flexShrink: 0, fontWeight: '600', letterSpacing: -0.2 },
  smartCount: { borderRadius: 12, paddingHorizontal: 8, minHeight: 23, justifyContent: 'center' },
  playlistTitle: { flexDirection: 'row', alignItems: 'center', marginTop: 20, marginBottom: 12 },
  heading: { flex: 1, fontWeight: '800', letterSpacing: -0.4 },
  switcher: { borderRadius: 23, padding: 2, borderWidth: 0.75 },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  add: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  playlistLine: { minHeight: 76 },
  separator: { position: 'absolute', left: listCover + gap, right: 0, bottom: 0, height: StyleSheet.hairlineWidth },
  gridItem: { marginBottom: 20 },
  gridContent: { gap: 9 },
  gridText: { gap: 4, paddingLeft: 2, paddingRight: 40, minHeight: 44, justifyContent: 'center' },
  gridMenu: { position: 'absolute', right: -4, bottom: 0 },
  text: { flex: 1, gap: 4 },
  name: { fontWeight: '600', letterSpacing: -0.25 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 18 },
  number: { flexShrink: 1, fontWeight: '500', fontVariant: ['tabular-nums'] },
  pinned: { width: 20, height: 18, alignItems: 'center', justifyContent: 'center', borderRadius: 7 },
  pin: { transform: [{ rotate: '30deg' }] },
  menu: { paddingHorizontal: 22, paddingBottom: 16 },
  menuItem: { flexDirection: 'row', alignItems: 'center', gap, minHeight: 52 },
  empty: { flexDirection: 'row', alignItems: 'center', gap, paddingVertical: 4 },
  search: { flexDirection: 'row', minHeight: 48, alignItems: 'center', gap: 3 },
})
