import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native'
import { useDockInset } from '@/components/BottomDock'
import FavoriteButton from '@/components/FavoriteButton'
import { handlePlay, handlePlayLater } from '@/components/OnlineList/listAction'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import HorizontalRail from '@/components/common/HorizontalRail'
import Image from '@/components/common/Image'
import { openPeekPreview } from '@/components/common/PeekPreviewModal'
import SpringPressable from '@/components/common/SpringPressable'
import SwipeableTrackRow from '@/components/common/SwipeableTrackRow'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { getListMusics } from '@/core/list'
import { playRecent, useRecentTracks } from '@/core/player/recent'
import { artists, bestEntries, bestTracks, matchesTitle, normalize, type Entry, type Song } from '@/core/search/catalog'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { useMyList } from '@/store/list/hook'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { type ListInfoItem } from '@/store/songlist/state'
import { deduplicationList } from '@/utils'
import { coverUrl } from '@/utils/cover'
import { useLayout } from '@/utils/hooks'
import { allMusicList, getListMusicSync } from '@/utils/listManage'
import { matchesPinyinQuery } from '@/utils/pinyin'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import PlaylistCard from '../SongList/components/Songlist/ListItem'
import { CatalogArt } from './Catalog'

type Track = LX.Music.MusicInfo

// Read warm lists on the first render. Only unopened playlists need a storage read.
export const useLibraryTracks = () => {
  const lists = useMyList()
  const recent = useRecentTracks()
  const savedIds = useMemo(() => lists.map(list => list.id), [lists])
  const read = useCallback(() => ({
    saved: deduplicationList(savedIds.flatMap(getListMusicSync)),
    defaults: getListMusicSync(LIST_IDS.DEFAULT),
  }), [savedIds])
  const [snapshot, setSnapshot] = useState(read)
  useEffect(() => {
    const ids = new Set([...savedIds, LIST_IDS.DEFAULT])
    const changed = (updated: string[]) => { if (updated.some(id => ids.has(id))) setSnapshot(read()) }
    global.app_event.on('myListMusicUpdate', changed)
    const missing = [...ids].filter(id => !allMusicList.has(id))
    let active = true
    if (missing.length) {
      void Promise.allSettled(missing.map(getListMusics)).then(results => {
        if (!active) return
        if (results.some(result => result.status == 'rejected')) toast(global.i18n.t('load_failed'))
        setSnapshot(read())
      })
    } else setSnapshot(read())
    return () => {
      active = false
      global.app_event.off('myListMusicUpdate', changed)
    }
  }, [savedIds, read])
  const all = useMemo(() => deduplicationList([...snapshot.saved, ...snapshot.defaults, ...recent]), [snapshot, recent])
  return { saved: snapshot.saved, all }
}

export const filterLibrary = (tracks: Track[], query: string) => query
  ? tracks.filter(song => matchesPinyinQuery(song.singer, query) || matchesPinyinQuery(song.name, query) || matchesPinyinQuery(song.meta.albumName, query))
  : []

export const openEntry = ({ type, name, author, source, id, img }: Entry) => {
  navigations.pushArtistAlbumScreen(commonState.componentIds.home!, { kind: type, name, author, source, id, img })
}

export const peekTrack = (song: Track, play: () => void, skip?: Entry['type']) => {
  const { i18n } = global
  const actions = [{ id: 'play', label: i18n.t('play'), icon: 'play', onPress: play }]
  const artist = artists(song)[0]
  if (artist && skip != 'artist') {
    actions.push({
      id: 'artist',
      label: i18n.t('peek_view_artist'),
      icon: 'artist',
      onPress: () => { global.app_event.openArtistDetail({ name: artist }) },
    })
  }
  if (skip != 'album' && song.source != 'local' && song.meta.albumId && song.meta.albumName) {
    const id = String(song.meta.albumId)
    actions.push({
      id: 'album',
      label: i18n.t('peek_view_album'),
      icon: 'album',
      onPress: () => {
        global.app_event.openAlbumDetail({ id, name: song.meta.albumName, author: song.singer, source: song.source, img: song.meta.picUrl ?? undefined })
      },
    })
  }
  openPeekPreview({ kind: 'track', song, actions })
}

const Heading = ({ title, action, onPress }: { title: string, action?: string, onPress?: () => void }) => {
  const { accent } = useGlassColors()
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" size={20} style={styles.title}>{title}</Text>
      {action && <TouchableOpacity accessibilityRole="button" onPress={onPress} style={styles.link}>
        <Text color={accent} size={14} style={styles.label}>{action}</Text>
        <AppIcon name="chevron-right" color={accent} size={15} />
      </TouchableOpacity>}
    </View>
  )
}

const BestMatch = ({ item, onPlay }: { item: Song | Entry, onPlay: (song: Song) => void }) => {
  const { theme, accent, primaryText, surface, cardBorder } = useGlassColors()
  const { isTablet } = useResponsive()
  const size = isTablet ? 112 : 88
  const t = useI18n()
  const kind = 'type' in item ? item.type : 'music'
  const label = kind == 'artist' ? t('artist_page_title') : t(`search_type_${kind}`)
  const subtitle = 'type' in item ? item.author : item.singer
  const press = () => { if ('type' in item) openEntry(item); else onPlay(item) }
  return (
    <>
      <Heading title={t('search_best_match')} />
      <SpringPressable accessibilityRole="button" scaleTo={0.98} onPress={press}
        onLongPress={'type' in item ? undefined : () => { peekTrack(item, press) }}
        style={isTablet ? styles.grow : styles.cardWrap} contentStyle={[styles.card, isTablet && styles.wideCard, { borderColor: cardBorder }]}>
        <Glass variant="artwork" radius={22} live />
        {'type' in item
          ? <CatalogArt item={item} size={size} />
          : <Image url={coverUrl(item.meta.picUrl, 480)} style={{ width: size, height: size, borderRadius: 13 }} />}
        <View style={styles.info}>
          <View style={[styles.badge, { backgroundColor: surface }]}>
            <Text size={12} style={styles.label} color={theme['c-750']}>{label}</Text>
          </View>
          <Text numberOfLines={2} size={21} style={styles.title}>{item.name}</Text>
          {!!subtitle && <Text numberOfLines={1} size={14} color={theme['c-650']}>{subtitle}</Text>}
        </View>
        <View style={[styles.circle, { backgroundColor: kind == 'music' ? accent : surface }]}>
          <AppIcon name={kind == 'music' ? 'play' : 'chevron-right'} filled size={20} color={kind == 'music' ? primaryText : accent} />
        </View>
      </SpringPressable>
    </>
  )
}

const RelatedPlaylists = ({ items, onMore }: { items: ListInfoItem[], onMore: () => void }) => {
  const t = useI18n()
  const { isTablet, isWide, gridColumns } = useResponsive()
  const { width, onLayout } = useLayout()
  const columns = Math.max(isTablet ? 4 : 3, gridColumns(170, 5, width))
  const cardWidth = isWide && width ? (width - (columns - 1) * 16) / columns : 134
  return (
    <>
      <Heading title={t('search_section_playlists')} action={t('home_all')} onPress={onMore} />
      <HorizontalRail onLayout={onLayout} contentContainerStyle={{ gap: isWide ? 16 : 14 }}>
        {items.slice(0, 10).map(item => (
          <PlaylistCard key={item.source + ':' + item.id} item={item} width={cardWidth}
            onPress={() => { navigations.pushSonglistDetailScreen(commonState.componentIds.home!, item) }} />
        ))}
      </HorizontalRail>
    </>
  )
}

interface Props {
  query: string
  top: number
  scrollRequest: number
  library: Track[]
  preview: string
  onSubmit: (word: string) => void
  tracks: Song[]
  artistList: Entry[]
  albumList: Entry[]
  playlists: ListInfoItem[]
  onType: (type: 'music' | 'songlist') => void
  loading: boolean
  failed: boolean
  onRetry: () => void
}

export default ({
  query, top, scrollRequest, library, preview, onSubmit, tracks, artistList, albumList, playlists,
  onType, loading, failed, onRetry,
}: Props) => {
  const list = useRef<FlatList<Track>>(null)
  const [expanded, setExpanded] = useState(false)
  const t = useI18n()
  const { theme, divider, accent } = useGlassColors()
  const current = usePlayerMusicInfo()
  const { isTablet, gutter } = useResponsive()
  const inset = useDockInset()
  useEffect(() => { list.current?.scrollToOffset({ offset: 0 }) }, [scrollRequest])
  const songs = useMemo(() => bestTracks(tracks).slice(0, 12), [tracks])
  const term = normalize(query)
  const best = songs.length
    ? bestEntries(query, songs[0], artistList, albumList).first ?? songs[0]
    : [...artistList, ...albumList].find(item => matchesTitle(item, term)) ?? artistList[0] ?? albumList[0]
  const empty = !best && !library.length && !playlists.length
  const paired = isTablet && !preview && !!best && library.length > 0
  const limit = paired ? 3 : 6
  const libraryHeading = !!library.length && (
    <Heading title={t('search_in_library')}
      action={library.length > limit ? expanded ? t('library_less') : t('home_all') : undefined}
      onPress={() => { setExpanded(!expanded) }} />
  )
  const localTracks = expanded ? library : library.slice(0, limit)
  const playLocal = (index: number) => {
    if (preview) onSubmit(preview)
    void playRecent(library, index, 'search__library').catch(() => { toast(t('load_failed')) })
  }
  const playOnline = (song: Song) => { handlePlay(song, songs) }
  const row = (item: Track, play: () => void) => (
    <View key={item.id} style={styles.row}>
      <TouchableOpacity accessibilityRole="button" style={styles.song} onPress={play} onLongPress={() => { peekTrack(item, play) }}>
        <Image url={coverUrl(item.meta.picUrl, 220)} style={styles.thumb} />
        <View style={[styles.songInfo, { borderBottomColor: divider }]}>
          <Text size={16} color={current.id == item.id ? accent : theme['c-font']} style={styles.label} numberOfLines={1}>{item.name}</Text>
          <Text size={13} color={theme['c-650']} numberOfLines={1}>{[item.singer, item.meta.albumName].filter(Boolean).join(' · ')}</Text>
        </View>
      </TouchableOpacity>
      <FavoriteButton song={item} />
    </View>
  )
  return (
    <FlatList key={isTablet ? 'grid' : 'list'} ref={list} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingTop: top, paddingBottom: inset + 24, paddingHorizontal: gutter }}
      numColumns={isTablet ? 2 : 1} columnWrapperStyle={isTablet ? styles.columns : undefined}
      data={paired ? localTracks.slice(limit) : localTracks} keyExtractor={song => song.id}
      ListHeaderComponent={paired
        ? <View style={styles.focus}>
            <View style={styles.half}><BestMatch item={best} onPlay={playOnline} /></View>
            <View style={styles.half}>
              {libraryHeading}
              {library.slice(0, limit).map((item, index) => row(item, () => { playLocal(index) }))}
            </View>
          </View>
        : <>
            {!preview && best && <BestMatch item={best} onPlay={playOnline} />}
            {libraryHeading}
          </>}
      renderItem={({ item, index }) => (
        <View style={isTablet && styles.cell}>
          {row(item, () => { playLocal(paired ? index + limit : index) })}
        </View>
      )}
      ListFooterComponent={preview ? null : <>
        {!!songs.length && <>
          <Heading title={t('search_section_songs')} action={t('search_view_all_songs')} onPress={() => { onType('music') }} />
          <View style={isTablet && [styles.columns, styles.grid]}>
            {songs.map(song => (
              <View key={song.id} style={isTablet && styles.cell}>
                <SwipeableTrackRow onSwipeRight={() => {
                  handlePlayLater([song], 'next')
                  toast(`${t('swipe_play_next')} · ${song.name}`)
                }}>
                  {row(song, () => { playOnline(song) })}
                </SwipeableTrackRow>
              </View>
            ))}
          </View>
        </>}
        {(failed || (loading && !songs.length) || empty) && (
          <Text color={theme['c-font-label']} style={styles.status} onPress={failed ? onRetry : undefined}>
            {t(failed ? 'list_error' : loading ? 'list_loading' : 'search_empty')}
          </Text>
        )}
        {!!playlists.length && <RelatedPlaylists items={playlists} onMore={() => { onType('songlist') }} />}
      </>} />
  )
}

const styles = StyleSheet.create({
  focus: { flexDirection: 'row', gap: 24 },
  half: { flex: 1 },
  grow: { flexGrow: 1 },
  columns: { marginHorizontal: -12 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: '50%', paddingHorizontal: 12 },
  heading: { marginTop: 12, minHeight: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { flexShrink: 1, fontWeight: '800', letterSpacing: -0.4 },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 2 },
  label: { fontWeight: '600' },
  cardWrap: { marginHorizontal: -2 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 15, borderRadius: 22, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  wideCard: { flexGrow: 1, minHeight: 154 },
  info: { flex: 1, gap: 4 },
  badge: { alignSelf: 'flex-start', paddingHorizontal: 9, paddingVertical: 3, borderRadius: 12 },
  circle: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  row: { flexDirection: 'row', alignItems: 'center' },
  song: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 46, height: 46, borderRadius: 9 },
  songInfo: { flex: 1, minHeight: 62, gap: 3, justifyContent: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  status: { textAlign: 'center', padding: 20 },
})
