import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, FlatList, StyleSheet, View } from 'react-native'
import { useDockInset } from '@/components/BottomDock'
import FavoriteButton from '@/components/FavoriteButton'
import { OfflineAllButton } from '@/components/OfflineQueueSheet'
import OnlineList, { type OnlineListType } from '@/components/OnlineList'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon'
import BrandArtworkPlaceholder from '@/components/common/BrandArtworkPlaceholder'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import Image from '@/components/common/Image'
import Input from '@/components/common/Input'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import Text from '@/components/common/Text'
import SpringPressable from '@/components/common/SpringPressable'
import { LIST_IDS, MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { setTempList } from '@/core/list'
import { cancelPendingDownloads, cleanInvalidOfflineSongs, hasDownload, removeOfflineSong, retryFailedDownloads, useDownloadedSongs, useDownloads, useOfflineQueue } from '@/core/music/offline'
import { playList } from '@/core/player/player'
import { clearRecentTracks } from '@/core/player/recent'
import { useI18n } from '@/lang'
import commonState from '@/store/common/state'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { getRandom, sizeFormate } from '@/utils/common'
import { coverUrl } from '@/utils/cover'
import { useHorizontalMode } from '@/utils/hooks'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useNetworkState } from '@/utils/network'
import { useResponsive } from '@/utils/responsive'
import { confirmDialog, toast } from '@/utils/tools'

type Song = LX.Music.MusicInfoOnline

// OnlineList already insets its artwork by 20dp.
const trackInset = 20

export const playCollection = (id: string, tracks: LX.Music.MusicInfo[], index = 0, title?: string) => {
  void setTempList(id, [...tracks], title).then(async() => playList(LIST_IDS.TEMP, index))
    .catch(() => { toast(global.i18n.t('load_failed')) })
}

interface Props {
  id: string
  owner: 'nav_library' | 'nav_today'
  title: string
  tracks: LX.Music.MusicInfo[]
  onClear?: () => void
  emptyText?: string
  emptyIcon?: AppIconName
  onBack: () => void
}

export const RecentCollection = (props: Pick<Props, 'owner' | 'tracks' | 'onBack'>) => {
  const t = useI18n()
  const clear = async() => {
    if (await confirmDialog({ message: t('recent_clear_confirm'), confirmButtonText: t('recent_clear') })) await clearRecentTracks()
  }
  return <TrackCollection {...props} id="recent" title={t('home_recent')} emptyText={t('recent_empty')} emptyIcon="headset" onClear={clear} />
}

const OfflineTools = ({ count, search, onSearch, onRemove }: {
  count: number
  search: string
  onSearch: (value: string) => void
  onRemove?: () => void
}) => {
  const t = useI18n()
  const { theme, accent, surface, radii } = useGlassColors()
  const { pending, failedSongs, progress, totalBytes } = useDownloads()
  const { completed, total } = useOfflineQueue()
  const [cleaning, setCleaning] = useState(false)
  const chip = [styles.chip, { backgroundColor: surface, borderRadius: radii.pill }]
  const clean = async() => {
    setCleaning(true)
    try {
      const count = await cleanInvalidOfflineSongs()
      toast(count ? t('offline_cleared_invalid', { count }) : t('offline_no_invalid'))
    } catch {
      toast(t('music_index_error'))
    } finally {
      setCleaning(false)
    }
  }
  return (
    <View style={styles.tools}>
      {(pending > 0 || failedSongs.length > 0) && (
        <View style={[styles.toolRow, styles.queue, { backgroundColor: surface, borderRadius: radii.card }]}>
          <View style={styles.info}>
            {pending > 0 && <Text size={13} style={styles.swapLabel}>{t('offline_queue_running', { done: completed, total })} · {progress}%</Text>}
            {failedSongs.length > 0 && <Text size={13} color={theme['c-700']}>{t('offline_queue_failed', { count: failedSongs.length })}</Text>}
          </View>
          {failedSongs.length > 0 && <SpringPressable accessibilityRole="button" contentStyle={chip} onPress={() => { void retryFailedDownloads() }}>
            <AppIcon name="refresh" color={accent} size={16} />
            <Text size={13} color={accent}>{t('offline_queue_retry')}</Text>
          </SpringPressable>}
          <SpringPressable accessibilityRole="button" contentStyle={styles.cancel} onPress={cancelPendingDownloads}>
            <Text size={14} color={accent}>{t('offline_queue_cancel')}</Text>
          </SpringPressable>
        </View>
      )}
      {count > 0 && (
        <View style={[styles.toolRow, styles.storage]}>
          <Text numberOfLines={2} size={13} style={styles.info} color={theme['c-700']}>
            {totalBytes > 0 ? t('offline_storage_used', { size: sizeFormate(totalBytes) }) : t('music_save_info')}
          </Text>
          <SpringPressable accessibilityRole="button" disabled={cleaning} contentStyle={chip} onPress={clean}>
            <AppIcon name={cleaning ? 'refresh' : 'sparkles'} color={accent} size={16} />
            <Text size={13} color={accent}>{t('offline_clear_invalid')}</Text>
          </SpringPressable>
          {onRemove && <SpringPressable accessibilityRole="button" contentStyle={chip} onPress={onRemove}>
            <AppIcon name="trash" color={accent} size={17} />
            <Text size={13} color={accent}>{t('delete')}</Text>
          </SpringPressable>}
        </View>
      )}
      {(count > 5 || !!search) && (
        <View style={styles.filter}>
          <Glass variant="chip" radius={radii.pill} />
          <AppIcon name="search" color={theme['c-650']} size={20} />
          <Input disableFullscreenUI value={search} onChangeText={onSearch} placeholder={t('offline_search_placeholder')}
            placeholderTextColor={theme['c-650']} size={15} returnKeyType="search" clearBtn={!!search} />
        </View>
      )}
    </View>
  )
}

// Local tracks have no online quality metadata. Keep them in their original playback order.
const MixedTracks = ({ tracks, onPlay }: { tracks: LX.Music.MusicInfo[], onPlay: (index: number) => void }) => {
  const inset = useDockInset()
  const { isTablet } = useResponsive()
  const columns = isTablet ? 2 : 1
  const { theme, accent, divider, radii } = useGlassColors()
  const current = usePlayerMusicInfo()
  const playing = useIsPlay()
  return (
    <FlatList key={columns} data={tracks} keyExtractor={song => song.id} numColumns={columns}
      columnWrapperStyle={isTablet ? styles.columns : undefined}
      contentContainerStyle={{ paddingHorizontal: trackInset, paddingBottom: inset }}
      renderItem={({ item, index }) => (
        <View style={[styles.choice, isTablet && styles.column, { borderTopColor: divider }]}>
          <SpringPressable accessibilityRole="button" style={styles.info} contentStyle={styles.track}
            onPress={() => { if (global.lx.homePagerIdle) onPlay(index) }}>
            <Image url={coverUrl(item.meta.picUrl, 220)} style={[styles.cover, { borderRadius: radii.art }]} />
            <View style={styles.info}>
              <Text size={17} numberOfLines={1} color={current.id == item.id ? accent : theme['c-font']}>{item.name}</Text>
              <Text size={13} numberOfLines={1} color={theme['c-650']}>{item.singer}</Text>
            </View>
            {current.id == item.id && <PlayingIndicator playing={playing} size={15} color={accent} />}
          </SpringPressable>
          <FavoriteButton song={item} />
        </View>
      )} />
  )
}

const TrackCollection = ({ id, owner, title, tracks, onClear, emptyIcon, emptyText, onBack }: Props) => {
  const t = useI18n()
  const { isTablet, contentMaxWidth, gutter } = useResponsive()
  const horizontal = useHorizontalMode()
  const rowType = isTablet && horizontal ? 'full' : 'medium'
  const { theme, accent, primaryText, surface, divider, radii } = useGlassColors()
  const list = useRef<OnlineListType>(null)
  const offline = id == 'offline'
  const daily = id.startsWith('daily__')
  const { connected } = useNetworkState()
  const downloads = useDownloadedSongs()
  const [onlyDownloaded, setOnlyDownloaded] = useState(false)
  const downloaded = useMemo(() => offline || !downloads.length ? [] : tracks.filter(song => hasDownload(song.id)), [offline, tracks, downloads])
  const showFilter = !offline && (!connected || downloaded.length > 0 || onlyDownloaded)
  const [choosing, setChoosing] = useState(false)
  const [search, setSearch] = useState('')
  const query = search.trim().toLowerCase()
  const filtered = onlyDownloaded ? downloaded : tracks
  const visible = useMemo(() => query
    ? filtered.filter(song => song.name.toLowerCase().includes(query) || song.singer.toLowerCase().includes(query))
    : filtered, [filtered, query])
  const online = useMemo(() => visible.filter((song): song is Song => song.source != 'local'), [visible])
  // Memoized rows keep their play handler when the list is filtered.
  const currentTracks = useRef(visible)
  const enter = useRef(new Animated.Value(0)).current
  const reduced = useReducedMotion()

  const shuffle = () => {
    updateSetting({ 'player.togglePlayMethod': MUSIC_TOGGLE_MODE.random })
    playCollection(id, visible, getRandom(0, visible.length), title)
  }
  const deleteLabel = t('delete')
  const remove = async(song: Song) => {
    if (!await confirmDialog({ title: song.name, message: t('offline_delete_confirm'), confirmButtonText: deleteLabel })) return
    setChoosing(false)
    await removeOfflineSong(song.id).then(() => { toast(t('offline_removed')) }, () => { toast(t('music_index_error')) })
  }

  const back = useCallback(() => {
    if (!list.current?.exitSelection()) onBack()
  }, [onBack])

  useBackHandler(useCallback(() => {
    if (commonState.navActiveId != owner || Object.keys(commonState.componentIds).length != 1) return false
    back()
    return true
  }, [owner, back]))

  useEffect(() => {
    if (!reduced) Animated.timing(enter, { toValue: 1, duration: 230, useNativeDriver: true }).start()
  }, [enter, reduced])

  useEffect(() => {
    currentTracks.current = visible
    list.current?.setList(online)
    list.current?.setStatus('end')
  }, [visible, online, rowType])

  return (
    <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: theme['c-content-background'] }, !reduced && {
      opacity: enter.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] }),
      transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [30, 0] }) }],
    }]}>
      <View style={[styles.canvas, { maxWidth: contentMaxWidth, paddingHorizontal: gutter - trackInset }]}>
        <View style={styles.header}>
          <SpringPressable accessibilityRole="button" accessibilityLabel={t('back')} contentStyle={styles.target} onPress={back}>
            <AppIcon name="back" size={24} color={accent} />
          </SpringPressable>
          <View style={styles.info}>
            <Text size={20} numberOfLines={1} style={styles.title}>{title}</Text>
            <Text numberOfLines={1} size={13} color={theme['c-700']}>
              {t('library_count', { n: visible.length })}
            </Text>
          </View>
          {onClear && tracks.length > 0 && (
            <SpringPressable accessibilityRole="button" contentStyle={styles.target} onPress={onClear}>
              <Text color={accent} size={14} style={styles.swapLabel}>{t('recent_clear')}</Text>
            </SpringPressable>
          )}
          {(offline || (!onlyDownloaded && id != 'recent' && online.length > 0)) && <OfflineAllButton songs={offline ? undefined : online} />}
          {visible.length > 1 && (
            <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_shuffle')} contentStyle={styles.target} onPress={shuffle}>
              <View style={[styles.shuffle, { backgroundColor: surface, borderRadius: radii.pill }]}>
                <AppIcon name="shuffle" size={18} color={accent} />
              </View>
            </SpringPressable>
          )}
          {visible.length > 0 && (
            <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_all')} contentStyle={styles.target}
              onPress={() => { playCollection(id, visible, 0, title) }}>
              <AppIcon name="play-circle" filled size={40} color={accent} />
            </SpringPressable>
          )}
        </View>
        {showFilter && (
          <View style={styles.tools}>
            <SpringPressable accessibilityRole="togglebutton" accessibilityState={{ checked: onlyDownloaded }}
              contentStyle={[styles.chip, { backgroundColor: onlyDownloaded ? accent : surface, borderRadius: radii.pill }]}
              onPress={() => { setOnlyDownloaded(value => !value) }}>
              <AppIcon name={onlyDownloaded ? 'check' : 'offline'} color={onlyDownloaded ? primaryText : accent} size={17} />
              <Text size={13} style={styles.swapLabel} color={onlyDownloaded ? primaryText : accent}>{t('offline_filter_only')}</Text>
            </SpringPressable>
          </View>
        )}
        {offline && <OfflineTools count={tracks.length} search={search} onSearch={setSearch}
          onRemove={online.length ? () => { setChoosing(true) } : undefined} />}
        {!visible.length
          ? <View style={styles.empty}>
              {query || onlyDownloaded
                ? <BrandArtworkPlaceholder variant="search" size={96} style={styles.emptyArt} />
                : <AppIcon name={emptyIcon ?? (daily ? 'refresh' : 'download')} size={44} color={theme['c-450']} />}
              <Text size={15} color={theme['c-750']}>{query || onlyDownloaded ? t('search_empty') : emptyText ?? t(daily ? 'library_empty' : 'music_save_empty')}</Text>
            </View>
          : online.length == visible.length
            ? <OnlineList key={rowType} ref={list} variant={offline ? 'offline' : 'search'} rowType={rowType} checkHomePagerIdle onPlayList={index => { playCollection(id, currentTracks.current, index, title) }} />
            : <MixedTracks tracks={visible} onPlay={index => { playCollection(id, visible, index, title) }} />}
      </View>
      {offline && choosing && online.length > 0 && (
        <GlassSheet title={deleteLabel} onClose={() => { setChoosing(false) }}>
          <FlatList data={online} keyExtractor={song => song.id} style={styles.choices}
            renderItem={({ item }) => (
              <SpringPressable accessibilityRole="button" accessibilityLabel={`${deleteLabel} · ${item.name} · ${item.singer}`}
                contentStyle={[styles.choice, { borderTopColor: divider }]} onPress={() => { void remove(item) }}>
                <Image url={coverUrl(item.meta.picUrl, 220)} style={[styles.cover, { borderRadius: radii.art }]} />
                <View style={styles.info}>
                  <Text size={16} numberOfLines={1}>{item.name}</Text>
                  <Text size={13} numberOfLines={1} color={theme['c-650']}>{item.singer}</Text>
                </View>
                <AppIcon name="trash" size={22} color={accent} />
              </SpringPressable>
            )} />
        </GlassSheet>
      )}
    </Animated.View>
  )
}

export default TrackCollection

const styles = StyleSheet.create({
  canvas: { flex: 1, width: '100%', alignSelf: 'center' },
  columns: { justifyContent: 'space-between' },
  column: { width: '49%' },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 3, paddingRight: 14, paddingVertical: 10 },
  target: { alignItems: 'center', justifyContent: 'center', height: 48, width: 48 },
  shuffle: { alignItems: 'center', justifyContent: 'center', width: 36, height: 36 },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', paddingHorizontal: trackInset, gap: 8, paddingBottom: 6 },
  toolRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  queue: { width: '100%', paddingVertical: 6, paddingHorizontal: 12 },
  storage: { flexBasis: 320, flexGrow: 1, flexShrink: 1 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 36, paddingHorizontal: 10 },
  cancel: { justifyContent: 'center', minHeight: 36, paddingHorizontal: 4 },
  filter: { flexBasis: 200, flexGrow: 1, flexShrink: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, minHeight: 40, gap: 4 },
  info: { flex: 1, gap: 2 },
  title: { fontWeight: '700', letterSpacing: -0.4 },
  swapLabel: { flexShrink: 1, fontWeight: '600' },
  choices: { flexShrink: 1, marginHorizontal: 20, marginBottom: 12 },
  choice: { flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: 12, borderTopWidth: StyleSheet.hairlineWidth },
  track: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 64 },
  cover: { width: 42, height: 42 },
  empty: { padding: 28, gap: 14, alignItems: 'center' },
  emptyArt: { borderRadius: 48 },
})
