import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react'
import { FlatList, Image as RNImage, RefreshControl, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import FavoriteButton from '@/components/FavoriteButton'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import HorizontalRail from '@/components/common/HorizontalRail'
import Image from '@/components/common/Image'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import { Skeleton } from '@/components/common/Skeleton'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useRecentTracks } from '@/core/player/recent'
import { bestTracks, songKey, type Song } from '@/core/search/catalog'
import { useI18n } from '@/lang'
import { getData } from '@/plugins/storage'
import { useStatusbarHeight } from '@/store/common/hook'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { coverUrl } from '@/utils/cover'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useNetworkState } from '@/utils/network'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import { peekTrack } from '../Views/Search/UnifiedResults'
import { MONTHS } from '../Views/Today/AtmosphereHeader'
import useDailyMix from '../Views/Today/useDailyMix'
import useHomeFeed from '../Views/Today/useHomeFeed'
import { playCollection } from '../Views/TrackCollection'

export interface MinimalPageRef {
  scrollToTop: () => void
}

interface HeaderProps {
  title: string
  caption: string
  onSettings: () => void
  onRefresh?: () => void
}

export const GalleryHeader = ({ title, caption, onSettings, onRefresh }: HeaderProps) => {
  const t = useI18n()
  const { theme } = useGlassColors()
  const { isTablet } = useResponsive()
  const top = useStatusbarHeight()
  return (
    <View style={[styles.header, { paddingTop: top + 19 }]}>
      <View style={styles.info}>
        <Text size={12} color={theme['c-600']} style={styles.caption}>{caption}</Text>
        <Text accessibilityRole="header" numberOfLines={1} adjustsFontSizeToFit size={32} style={styles.title}>{title}</Text>
      </View>
      {onRefresh && (
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('home_refresh')} onPress={onRefresh}
          contentStyle={styles.tool} scaleTo={0.88} haptic>
          <Glass radius={22} variant="chip" live />
          <AppIcon name="refresh" size={20} />
        </SpringPressable>
      )}
      {!isTablet && <SpringPressable accessibilityRole="button" accessibilityLabel={t('nav_setting')} onPress={onSettings}
        contentStyle={styles.tool} scaleTo={0.88} haptic>
        <Glass radius={22} variant="chip" live />
        <AppIcon name="settings" size={21} />
      </SpringPressable>}
    </View>
  )
}

const PlayingOverlay = () => (
  <View style={styles.playing}><PlayingIndicator playing={useIsPlay()} size={18} /></View>
)

export const TrackRow = ({ song, onPress }: { song: LX.Music.MusicInfo, onPress: () => void }) => {
  const { theme, accent } = useGlassColors()
  const current = usePlayerMusicInfo().id == song.id
  return (
    <View style={styles.row}>
      <SpringPressable accessibilityRole="button" onPress={onPress} onLongPress={() => { peekTrack(song, onPress) }}
        scaleTo={0.98} style={styles.flex} contentStyle={styles.track}>
        <View style={styles.thumb}>
          <Image url={coverUrl(song.meta.picUrl, 220)} style={styles.art} />
          {current && <PlayingOverlay />}
          <View style={[styles.rim, styles.thumb]} />
        </View>
        <View style={styles.info}>
          <Text size={16} numberOfLines={1} style={styles.name} color={current ? accent : theme['c-font']}>{song.name}</Text>
          <Text size={14} numberOfLines={1} color={theme['c-650']}>{song.singer}</Text>
        </View>
      </SpringPressable>
      <FavoriteButton song={song} />
    </View>
  )
}

const Spotlight = ({ tracks, day, cached, split }: { tracks: Song[], day: string, cached: boolean, split: boolean }) => {
  const t = useI18n()
  const song = tracks[0]
  const title = t(cached ? 'daily_cached' : 'daily_title')
  // coverUrl exposes only preset sizes. Resize the NetEase rendition before its first request.
  const art = coverUrl(song.meta.picUrl, 960)
  return (
    <View style={[styles.spotlight, split ? styles.mainCard : styles.singleCard]}>
      <Backdrop pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image url={split ? art : art?.replace(/\?param=\d+y\d+$/, '?param=600y600')} style={styles.art} />
        <RNImage source={cardFadeImage} resizeMode="stretch" style={styles.fade} />
      </Backdrop>
      <View style={styles.badge}>
        <Glass variant="artwork" radius={17} onArtwork live />
        <Text color="#fff" numberOfLines={1} size={13} style={styles.badgeLabel}>
          {cached ? title : t('minimal_daily_badge', { count: tracks.length })}
        </Text>
      </View>
      <View style={styles.byline}>
        <View style={styles.info}>
          <Text size={24} numberOfLines={2} color="#fff" style={styles.headline}>{song.name}</Text>
          <Text size={15} numberOfLines={1} color="#ffffffcc">{song.singer}</Text>
        </View>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_all') + ' · ' + title}
          scaleTo={0.86} haptic contentStyle={styles.play}
          onPress={() => { playCollection('daily__' + day, tracks, 0, title) }}>
          <Glass variant="artwork" onArtwork radius={28} live />
          <AppIcon name="play" filled color="#fff" size={27} style={styles.playIcon} />
        </SpringPressable>
      </View>
      <View pointerEvents="none" style={[styles.rim, styles.edge]} />
    </View>
  )
}

const Records = ({ tracks, split }: { tracks: Song[], split: boolean }) => {
  const t = useI18n()
  const { theme } = useGlassColors()
  const title = t('minimal_gallery_title')
  const records = tracks.map((song, index) => {
    const play = () => { playCollection('minimal_gallery', tracks, index, title) }
    return (
      <SpringPressable key={song.id} accessibilityRole="button" onPress={play} onLongPress={() => { peekTrack(song, play) }}
        style={split && styles.tile} contentStyle={split ? styles.tileContent : styles.record}>
        <View style={split ? StyleSheet.absoluteFill : styles.sleeve}>
          <Image url={coverUrl(song.meta.picUrl, 480)} style={styles.art} />
          {split && <RNImage source={cardFadeImage} resizeMode="stretch" style={styles.fade} />}
          <View style={[styles.rim, styles.recordRim]} />
        </View>
        <Text size={16} numberOfLines={1} style={styles.name} color={split ? '#fff' : theme['c-font']}>{song.name}</Text>
        <Text size={13} numberOfLines={1} color={split ? '#ffffffd9' : theme['c-650']}>{song.singer}</Text>
      </SpringPressable>
    )
  })
  if (split) {
    return (
      <View style={styles.records}>
        <Text accessibilityRole="header" size={22} style={[styles.section, styles.recordsTitle]}>{title}</Text>
        <View style={styles.tiles}>{records}</View>
      </View>
    )
  }
  return (
    <>
      <Text accessibilityRole="header" size={22} style={styles.section}>{title}</Text>
      <HorizontalRail contentContainerStyle={styles.rail} snapToInterval={172} decelerationRate="fast">
        {records}
      </HorizontalRail>
    </>
  )
}

const selectTracks = (daily: Song[], chart: Song[], gallerySize: number) => {
  const gallery: Song[] = []
  const seen = new Set(daily.length ? [songKey(daily[0])] : [])
  const covers = new Set([daily[0]?.meta.picUrl])
  for (const song of [...chart, ...daily]) {
    const pic = song.meta.picUrl
    if (!pic || covers.has(pic) || seen.has(songKey(song))) continue
    covers.add(pic)
    seen.add(songKey(song))
    gallery.push(song)
    if (gallery.length == gallerySize) break
  }
  const picks = bestTracks([...daily, ...chart]).filter(song => !seen.has(songKey(song)))
  return { gallery, picks }
}

export default forwardRef<MinimalPageRef, { bottomInset: number, onSettings: () => void }>(({ bottomInset, onSettings }, ref) => {
  const t = useI18n()
  const { accent } = useGlassColors()
  const { isTablet } = useResponsive()
  const columns = isTablet ? 2 : 1
  const reduced = useReducedMotion()
  const list = useRef<FlatList<Song>>(null)
  const { connected, refresh: checkNetwork } = useNetworkState()
  const [sort, setSort] = useState<'hot' | 'new'>()
  // Match the standard home's snapshot key even if its playlist sort was changed.
  useEffect(() => {
    void getData<{ sort: string }>('home.today.cards').then(saved => {
      setSort(saved?.sort == 'new' ? 'new' : 'hot')
    }, () => {
      setSort('hot')
      toast(global.i18n.t('today_pref_error'))
    })
  }, [])
  const feed = useHomeFeed(sort, 3)
  const { visible, refresh: refreshFeed } = feed
  const recent = useRecentTracks()
  const { mix, loading } = useDailyMix(feed.day, visible && connected, feed.songs, recent)
  const { gallery, picks } = useMemo(() => selectTracks(mix?.tracks ?? [], feed.songs, isTablet ? 4 : 10), [mix, feed.songs, isTablet])
  const split = isTablet && gallery.length > 0
  const today = new Date()
  const date = MONTHS[today.getMonth()] + ' ' + String(today.getDate()).padStart(2, '0')
  const refresh = () => {
    checkNetwork()
    if (connected) refreshFeed()
  }
  const wasOffline = useRef(false)
  useEffect(() => {
    if (!connected) wasOffline.current = true
    else if (visible && wasOffline.current) {
      wasOffline.current = false
      refreshFeed(false)
    }
  }, [connected, visible, refreshFeed])
  useImperativeHandle(ref, () => ({
    scrollToTop: () => { list.current?.scrollToOffset({ offset: 0, animated: !reduced }) },
  }), [reduced])

  return (
    <FlatList key={columns} numColumns={columns} ref={list} data={picks} keyExtractor={song => song.id} showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingBottom: bottomInset }}
      refreshControl={<RefreshControl refreshing={feed.refreshing} onRefresh={refresh} colors={[accent]} tintColor={accent} />}
      ListHeaderComponent={(
        <>
          <GalleryHeader title={t('minimal_tab_discover')} caption={date} onSettings={onSettings} onRefresh={refresh} />
          <View style={split && styles.gallery}>
            {mix?.tracks.length
              ? <Spotlight tracks={mix.tracks} day={mix.day} cached={mix.day != feed.day} split={split} />
              : connected && (feed.loading || (loading && !feed.failed))
                ? <Skeleton style={[styles.spotlight, split ? styles.mainCard : styles.singleCard]} />
                : <SpringPressable accessibilityRole="button" onPress={refresh} style={split && styles.mainCard}
                    contentStyle={[styles.retry, split && styles.flex]}>
                    <AppIcon name="refresh" color={accent} size={20} />
                    <Text color={accent}>{t(connected ? 'daily_empty' : 'offline_banner_title')}</Text>
                  </SpringPressable>}
            {gallery.length > 0 && <Records tracks={gallery} split={split} />}
          </View>
          {picks.length > 0 && <Text accessibilityRole="header" size={22} style={styles.section}>{t('minimal_picks_title')}</Text>}
        </>
      )}
      renderItem={({ item, index }) => {
        const row = <TrackRow song={item} onPress={() => {
          playCollection('minimal_picks', picks, index, t('minimal_picks_title'))
        }} />
        return isTablet ? <View style={styles.column}>{row}</View> : row
      }} />
  )
})

const styles = StyleSheet.create({
  flex: { flex: 1 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 24, gap: 10, paddingBottom: 24 },
  caption: { fontVariant: ['tabular-nums'], fontWeight: '600', letterSpacing: 1.3, includeFontPadding: false },
  title: { fontWeight: '800', letterSpacing: -0.8, includeFontPadding: false },
  tool: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff01',
    elevation: 3,
    shadowColor: '#343442',
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.11,
  },
  gallery: { flexDirection: 'row', marginHorizontal: 24, gap: 24 },
  spotlight: { padding: 20, borderRadius: 28, overflow: 'hidden', justifyContent: 'space-between' },
  singleCard: { marginHorizontal: 24, height: 326 },
  mainCard: { flex: 1, minHeight: 300 },
  art: { width: '100%', height: '100%' },
  fade: { position: 'absolute', bottom: 0, width: '100%', height: '70%', tintColor: '#090910', opacity: 0.91 },
  badge: { alignSelf: 'flex-start', borderRadius: 17, paddingHorizontal: 14, minHeight: 34, justifyContent: 'center', backgroundColor: '#10101a38' },
  badgeLabel: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  byline: { flexDirection: 'row', alignItems: 'flex-end', gap: 14, padding: 2 },
  headline: { fontWeight: '700', letterSpacing: -0.45, includeFontPadding: false },
  play: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', backgroundColor: '#ffffff22' },
  playIcon: { marginLeft: 3 },
  retry: { minHeight: 100, gap: 12, alignItems: 'center', justifyContent: 'center' },
  section: { marginTop: 32, marginBottom: 14, marginHorizontal: 24, fontWeight: '700', letterSpacing: -0.45 },
  records: { width: '38%' },
  recordsTitle: { marginTop: 0, marginHorizontal: 0 },
  tiles: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 12 },
  tile: { width: '48%' },
  tileContent: { width: '100%', aspectRatio: 1, borderRadius: 20, overflow: 'hidden', justifyContent: 'flex-end', gap: 2, padding: 12 },
  recordRim: { borderRadius: 20 },
  rail: { paddingHorizontal: 24, gap: 16 },
  record: { width: 156, gap: 3 },
  sleeve: { width: 156, height: 156, borderRadius: 20, overflow: 'hidden', marginBottom: 7 },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: 0.75, borderColor: '#ffffff46', borderTopColor: '#ffffff8a' },
  edge: { borderRadius: 28 },
  column: { width: '50%' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 24, paddingRight: 14, gap: 8 },
  track: { flexDirection: 'row', alignItems: 'center', height: 72, gap: 14 },
  thumb: { width: 52, height: 52, borderRadius: 14, overflow: 'hidden' },
  playing: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#0d0d185e' },
  info: { flex: 1, gap: 4 },
  name: { fontWeight: '600', letterSpacing: -0.15 },
})
