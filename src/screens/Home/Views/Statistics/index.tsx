import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Animated, FlatList, Image as RNImage, StyleSheet, useAnimatedValue, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useDockInset } from '@/components/BottomDock'
import AppIcon from '@/components/common/AppIcon'
import FilterTabs from '@/components/common/FilterTabs'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassTabs from '@/components/common/GlassTabs'
import Image from '@/components/common/Image'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import PlaylistCover from '@/components/common/PlaylistCover'
import SharePosterModal, { type StatsPosterData } from '@/components/common/SharePosterModal'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { SelectionBack } from '@/components/OnlineList/MultipleModeBar'
import { LIST_IDS } from '@/config/constant'
import { setTempList } from '@/core/list'
import { filterByRange, listeningTime, rankings, rankTracks, rhythmSummary, type Category, type Order, type Rank, type TimeRange } from '@/core/music/rankings'
import { clearListening, useLiveListening, type ListeningRecord, type Totals } from '@/core/player/listening'
import { playList } from '@/core/player/player'
import { playRecent } from '@/core/player/recent'
import { songKey } from '@/core/search/catalog'
import { useI18n } from '@/lang'
import { useNavActiveId } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { useMusicList, useMyList } from '@/store/list/hook'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { createTimingConfig } from '@/theme/motion'
import { coverUrl } from '@/utils/cover'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { confirmDialog, toast } from '@/utils/tools'

const categories: Category[] = ['tracks', 'artist', 'lists', 'source']
const orders: Order[] = ['ms', 'count']
const ranges: TimeRange[] = ['7d', '30d', 'year', 'all']
const periods = [
  { id: 'morning', color: '#E5AC40' },
  { id: 'afternoon', color: '#489CE8' },
  { id: 'evening', color: '#F17D51' },
  { id: 'night', color: '#9773E6' },
] as const
const medals = [
  { tint: '#E4AB38', light: '#885508', dark: '#FFD375' },
  { tint: '#99A9BE', light: '#4C5C70', dark: '#D5E1F2' },
  { tint: '#CE8255', light: '#884623', dark: '#FFBD95' },
]
const chartHeight = 84
const percentage = (value: number) => value > 0 && value < 1 ? '<1%' : Math.round(value) + '%'

const PlaylistArt = ({ id }: { id: string }) => {
  const tracks = useMusicList(id)
  return <PlaylistCover listId={id} tracks={tracks} size={44} radius={8} />
}

const Summary = ({ total, trackCount, split }: { total: Totals, trackCount: number, split: boolean }) => {
  const t = useI18n()
  const { theme, accent, chipBg, chipBorder, divider, specularTop } = useGlassColors()
  return (
    <View style={[styles.summary, split && styles.summaryColumn, { borderColor: divider, borderTopColor: specularTop }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Glass variant="bar" radius={24} live />
        <RNImage source={cardFadeImage} fadeDuration={0} resizeMode="stretch"
          style={[styles.heroLight, styles.warmLight, { tintColor: accent, opacity: theme.isDark ? 0.42 : 0.27 }]} />
        <RNImage source={cardFadeImage} fadeDuration={0} resizeMode="stretch"
          style={[styles.heroLight, styles.coolLight, { opacity: theme.isDark ? 0.48 : 0.32 }]} />
      </View>
      <View style={styles.report}>
        <AppIcon name="wave" size={21} color={accent} />
        <Text size={14} numberOfLines={1} adjustsFontSizeToFit style={styles.reportTitle}>{t('stats_poster_subtitle')}</Text>
        <View style={[styles.plays, { backgroundColor: chipBg, borderColor: chipBorder }]}
          accessible accessibilityLabel={t('stats_total_plays') + ' ' + total.count}>
          <AppIcon name="play" filled size={12} color={theme['c-750']} />
          <Text size={12} color={theme['c-750']} style={styles.share}>{t('stats_count', { n: total.count })}</Text>
        </View>
      </View>
      <View style={styles.metrics}>
        <View style={styles.duration} accessible>
          <Text size={split ? 44 : 37} numberOfLines={1} adjustsFontSizeToFit style={styles.value}>{listeningTime(total.ms)}</Text>
          <Text size={13} color={theme['c-700']} numberOfLines={1}>{t('stats_total_time')}</Text>
        </View>
        <View style={[styles.rule, { backgroundColor: divider }]} />
        <View style={styles.trackCount} accessible>
          <Text size={split ? 44 : 37} numberOfLines={1} adjustsFontSizeToFit style={styles.value}>{trackCount}</Text>
          <Text size={13} color={theme['c-700']} numberOfLines={1}>{t('stats_total_music')}</Text>
        </View>
      </View>
    </View>
  )
}

const RhythmBar = ({ color, ratio }: { color: string, ratio: number }) => {
  const reduced = useReducedMotion()
  // Move the rounded fill inside a fixed clip so the cap keeps its shape at any height.
  const offset = chartHeight - (ratio ? Math.max(4, Math.round(chartHeight * ratio)) : 0)
  const translateY = useAnimatedValue(reduced ? offset : chartHeight)
  useLayoutEffect(() => {
    if (reduced) {
      translateY.setValue(offset)
      return
    }
    const animation = Animated.timing(translateY, { ...createTimingConfig('slow', false, 'decelerate'), toValue: offset })
    animation.start()
    return () => { animation.stop() }
  }, [offset, reduced, translateY])
  return (
    <View style={[styles.pill, { backgroundColor: color + '1C' }]}>
      <Animated.View style={[styles.pillFill, { backgroundColor: color, transform: [{ translateY }] }]}>
        <RNImage source={cardFadeImage} resizeMode="stretch" fadeDuration={0} style={styles.capLight} />
        <View style={styles.cap} />
      </Animated.View>
    </View>
  )
}

const RankBadge = ({ index }: { index: number }) => {
  const theme = useTheme()
  const medal = medals[index]
  return (
    <View style={[styles.badge, medal && { backgroundColor: medal.tint + '2A', borderColor: medal.tint + '57' }]}>
      <Text size={14} numberOfLines={1} adjustsFontSizeToFit style={styles.rank}
        color={medal ? (theme.isDark ? medal.dark : medal.light) : theme['c-650']}>{index + 1}</Text>
    </View>
  )
}

const Progress = ({ share, color, rail }: { share: number, color: string, rail: string }) => (
  <View style={[styles.bar, { backgroundColor: rail }]}>
    {share > 0 && <View style={[styles.fill, { width: `${share}%`, backgroundColor: color }]} />}
  </View>
)

const Rhythm = ({ history }: { history: ListeningRecord[] }) => {
  const t = useI18n()
  const theme = useTheme()
  const rhythm = rhythmSummary(history)
  const peak = Math.max(...rhythm.map(item => item.ms))
  return (
    <View style={styles.section}>
      <Text size={17} style={styles.cardTitle}>{t('stats_rhythm')}</Text>
      <View style={styles.chart}>
        {periods.map(({ id, color }, index) => {
          const { ms, percent } = rhythm[index]
          return (
            <View key={id} style={styles.metric} accessible>
              <Text size={15} style={styles.share}>{peak ? percentage(percent) : '—'}</Text>
              <RhythmBar ratio={peak ? ms / peak : 0} color={color} />
              <Text size={13} numberOfLines={1} adjustsFontSizeToFit>{t(`stats_rhythm_${id}`)}</Text>
              <Text size={12} numberOfLines={1} adjustsFontSizeToFit color={theme['c-650']} style={styles.number}>{listeningTime(ms)}</Text>
            </View>
          )
        })}
      </View>
    </View>
  )
}

const Highlights = ({ rhythmHistory, artists, order, onArtist }: {
  rhythmHistory: ListeningRecord[] | null
  artists: Rank[]
  order: Order
  onArtist: (id: string) => void
}) => {
  const t = useI18n()
  const { theme, cardBg, cardBorder, radii, divider } = useGlassColors()
  const measure = order == 'ms' && !artists[0]?.ms ? 'count' : order
  const total = artists.reduce((sum, artist) => sum + artist[measure], 0)
  const top = artists.slice(0, 3).filter(artist => artist[measure] > 0)
  if (!rhythmHistory && !top.length) return null
  return (
    <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder, borderRadius: radii.card }]}>
      {rhythmHistory && <Rhythm history={rhythmHistory} />}
      {top.length > 0 && <View style={styles.section}>
        <Text size={17} style={styles.cardTitle}>{t('stats_top_artists')}</Text>
        <View>
          {top.map((artist, index) => {
            const share = 100 * artist[measure] / total
            return (
              <SpringPressable key={artist.id} accessibilityRole="button" contentStyle={styles.artistRow}
                onPress={() => { onArtist(artist.id) }} scaleTo={0.98}>
                <RankBadge index={index} />
                <View style={styles.artist}>
                  <Text size={15} numberOfLines={1} style={styles.artistName}>{artist.name}</Text>
                  <Progress share={share} color={medals[index].tint} rail={divider} />
                </View>
                <Text size={13} style={[styles.share, styles.artistShare]}>{percentage(share)}</Text>
                <AppIcon name="chevron-right" size={17} color={theme['c-500']} />
              </SpringPressable>
            )
          })}
        </View>
      </View>}
    </View>
  )
}

export default () => {
  const t = useI18n()
  const { theme, accent, primaryText, surface, divider, radii, cardBg, cardBorder } = useGlassColors()
  const { contentMaxWidth, gutter, isTablet } = useResponsive()
  const inset = useDockInset()
  const active = useNavActiveId() == 'nav_stats'
  const current = usePlayerMusicInfo()
  const playing = useIsPlay()
  const [range, setRange] = useState<TimeRange>('all')
  const listening = useLiveListening(active)
  const history = filterByRange(listening, range)
  const [poster, setPoster] = useState<StatsPosterData | null>(null)
  const lists = useMyList()
  const [category, setCategory] = useState<Category>('tracks')
  const [order, setOrder] = useState<Order>('ms')
  const [selected, select] = useState<string>()
  const headerBack = useContext(SelectionBack)
  const list = useRef<FlatList<Rank>>(null)
  const reduced = useReducedMotion()
  const motion = useAnimatedValue(1)
  const back = useCallback(() => {
    if (!active || !selected || Object.keys(commonState.componentIds).length != 1) return false
    select(undefined)
    return true
  }, [active, selected])
  useBackHandler(back)
  useEffect(() => {
    if (!headerBack || !active || !selected) return
    headerBack.current = back
    return () => { headerBack.current = null }
  }, [headerBack, back, active, selected])
  useLayoutEffect(() => {
    list.current?.scrollToOffset({ offset: 0, animated: false })
    if (reduced) {
      motion.setValue(1)
      return
    }
    motion.setValue(0)
    Animated.spring(motion, { toValue: 1, stiffness: 300, damping: 27, mass: 0.72, useNativeDriver: true }).start()
  }, [category, order, range, selected, reduced, motion])

  const groups = rankings(history, category, order)
  const rankedArtists = () => category == 'artist' ? groups : rankings(history, 'artist', order)
  const group = groups.find(item => item.id == selected)
  const showHighlights = !group && history.length > 0
  const split = isTablet && showHighlights
  const rows = group ? rankTracks(group.tracks, order) : groups
  const singles = !!group || category == 'tracks'
  const total = group ?? history.reduce((sum, item) => ({ ms: sum.ms + item.ms, count: sum.count + item.count }), { ms: 0, count: 0 })
  const trackCount = singles ? rows.length : new Set(history.map(item => songKey(item.song))).size
  const categoryTitle = (item: Rank) => {
    if (category == 'source') return t(`source_${item.tracks[0].song.source}`)
    if (category != 'lists') return item.name
    const list = lists.find(list => list.id == item.id)
    if (list) return list.name
    switch (item.id) {
      case 'home.recent.tracks': return t('home_recent')
      case 'daily': return t('daily_title')
      case 'stats': return t('nav_stats')
      case 'search': return t('nav_search')
      case 'offline':
      case LIST_IDS.DOWNLOAD: return t('music_saved')
      case 'queue': return t('play_later')
    }
    return item.name || t('list_name_temp')
  }
  const open = (item: Rank, index: number) => {
    if (singles) {
      void playRecent(rows.map(row => row.tracks[0].song), index, 'stats').catch(() => { toast(t('load_failed')) })
    } else select(item.id)
  }
  const playAll = () => {
    void setTempList('stats', rows.map(row => row.tracks[0].song))
      .then(async() => playList(LIST_IDS.TEMP, 0))
      .catch(() => { toast(t('load_failed')) })
  }
  const share = () => {
    const tracks = category == 'tracks' ? groups : rankTracks(history, order)
    setPoster({
      kind: 'stats',
      rangeLabel: t(`stats_range_${range}`),
      totalTime: listeningTime(total.ms),
      trackCount,
      topArtist: rankedArtists()[0]?.name,
      pic: tracks[0].tracks[0].song.meta.picUrl,
      topTracks: tracks.slice(0, 5).map(item => ({
        name: item.name,
        singer: item.tracks[0].song.singer,
        detail: order == 'ms' ? listeningTime(item.ms) : t('stats_count', { n: item.count }),
      })),
    })
  }
  const clear = async() => {
    if (!await confirmDialog({ message: t('stats_clear_confirm'), confirmButtonText: t('stats_clear') })) return
    try {
      await clearListening()
      toast(t('stats_cleared'))
    } catch {
      toast(t('stats_error'))
    }
  }

  return (
    <View style={[styles.page, { maxWidth: contentMaxWidth, paddingHorizontal: gutter }]}>
      {!group && <GlassTabs compact items={categories.map(id => ({ id, label: t(`stats_${id}`) }))}
        value={category} onChange={setCategory} />}
      <Animated.View style={[styles.body, {
        opacity: motion.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }),
        transform: [{ translateY: motion.interpolate({ inputRange: [0, 1], outputRange: [10, 0] }) }],
      }]}>
        <FlatList ref={list} showsVerticalScrollIndicator={false} data={rows} keyExtractor={item => item.id}
          contentContainerStyle={{ paddingBottom: inset + 24 }}
          ListHeaderComponent={<>
            {group
              ? <SpringPressable accessibilityRole="button" accessibilityLabel={t('back')} contentStyle={styles.group} onPress={back}>
                  <AppIcon name="back" color={accent} size={25} />
                  <Text style={styles.groupName} size={25} numberOfLines={1}>{categoryTitle(group)}</Text>
                  <Text size={13} color={theme['c-650']}>{t(`stats_range_${range}`)}</Text>
                </SpringPressable>
              : <FilterTabs compact items={ranges.map(action => ({ action, label: t(`stats_range_${action}`) }))}
                  value={range} onChange={setRange} />}
            <View style={split && styles.columns}>
              <Summary total={total} trackCount={trackCount} split={split} />
              {split && <View style={[styles.card, styles.chartColumn, { backgroundColor: cardBg, borderColor: cardBorder, borderRadius: radii.card }]}>
                <Rhythm history={history} />
              </View>}
            </View>
            {!group && <View style={[styles.actions, split && styles.columns]}>
              <SpringPressable accessibilityRole="button" accessibilityLabel={t('stats_share_card')} onPress={share}
                disabled={!history.length} style={[styles.action, !history.length && styles.disabled]}
                contentStyle={[styles.actionContent, { borderRadius: radii.pill, backgroundColor: accent }]}>
                <AppIcon name="share" size={17} color={primaryText} />
                <Text size={14} numberOfLines={1} adjustsFontSizeToFit color={primaryText} style={styles.actionLabel}>{t('stats_share_card')}</Text>
              </SpringPressable>
              <SpringPressable accessibilityRole="button" accessibilityLabel={t('stats_clear')} onPress={clear}
                disabled={!listening.length} style={[styles.action, !listening.length && styles.disabled]}
                contentStyle={[styles.actionContent, { borderRadius: radii.pill, backgroundColor: surface }]}>
                <AppIcon name="trash" size={18} color={theme['c-700']} />
                <Text size={14} numberOfLines={1} adjustsFontSizeToFit color={theme['c-700']} style={styles.actionLabel}>{t('stats_clear')}</Text>
              </SpringPressable>
            </View>}
            {group && <View style={styles.actions}>
              <SpringPressable accessibilityRole="button" style={styles.action} onPress={playAll}
                contentStyle={[styles.actionContent, { borderRadius: radii.pill, backgroundColor: accent }]}>
                <AppIcon name="play" filled size={20} color={primaryText} />
                <Text size={14} numberOfLines={1} adjustsFontSizeToFit color={primaryText} style={styles.actionLabel}>{t('stats_play_all_artist')}</Text>
              </SpringPressable>
              {category == 'artist' && <SpringPressable accessibilityRole="button" style={styles.action}
                onPress={() => { global.app_event.openArtistDetail({ name: group.name }) }}
                contentStyle={[styles.actionContent, { borderRadius: radii.pill, backgroundColor: surface }]}>
                <AppIcon name="search" size={19} color={accent} />
                <Text size={14} numberOfLines={1} adjustsFontSizeToFit color={accent} style={styles.actionLabel}>{t('stats_search_artist')}</Text>
              </SpringPressable>}
            </View>}
            {showHighlights && <Highlights rhythmHistory={split ? null : history} artists={rankedArtists()} order={order}
              onArtist={id => {
                setCategory('artist')
                select(id)
              }} />}
            <View style={styles.heading}>
              <Text numberOfLines={1} size={20} style={styles.title}>{t(`stats_${singles ? 'tracks' : category}_title`)}</Text>
              <GlassTabs compact value={order} onChange={setOrder}
                items={orders.map(id => ({ id, label: t(id == 'ms' ? 'stats_duration' : 'stats_plays') }))} />
            </View>
          </>}
          ListEmptyComponent={<Text color={theme['c-650']} style={styles.empty} size={15}>{t('stats_empty')}</Text>}
          renderItem={({ item, index }) => {
            const song = item.tracks[0].song
            return (
              <SpringPressable accessibilityRole="button" contentStyle={styles.row} onPress={() => { open(item, index) }} scaleTo={0.98}>
                <RankBadge index={index} />
                {!singles && category == 'lists' && lists.some(list => list.id == item.id)
                  ? <PlaylistArt id={item.id} />
                  : <View style={[styles.cover, !singles && category == 'artist' && styles.round]}>
                      <Image url={coverUrl(song.meta.picUrl, 220)} style={styles.cover} />
                      {singles && item.tracks.some(track => track.song.id == current.id) && <View pointerEvents="none" style={styles.overlay}>
                        <PlayingIndicator playing={playing && active} size={16} />
                      </View>}
                    </View>}
                <View style={styles.line}>
                  <View style={styles.text}>
                    <Text size={16} numberOfLines={1} style={styles.name}>
                      {singles ? item.name : categoryTitle(item)}
                    </Text>
                    <Text numberOfLines={1} size={13} color={theme['c-650']}>
                      {singles ? song.singer : t('library_count', { n: new Set(item.tracks.map(track => songKey(track.song))).size })}
                    </Text>
                    <Progress share={rows[0][order] ? 100 * item[order] / rows[0][order] : 0}
                      color={index < 3 ? medals[index].tint : accent} rail={divider} />
                  </View>
                  <View style={styles.numbers}>
                    <Text numberOfLines={1} adjustsFontSizeToFit size={14} style={styles.number}>
                      {order == 'ms' ? listeningTime(item.ms) : t('stats_count', { n: item.count })}
                    </Text>
                    <Text numberOfLines={1} adjustsFontSizeToFit size={12} color={theme['c-650']} style={styles.number}>
                      {order == 'ms' ? t('stats_count', { n: item.count }) : listeningTime(item.ms)}
                    </Text>
                  </View>
                  {!singles && <AppIcon name="chevron-right" size={18} color={theme['c-500']} />}
                </View>
              </SpringPressable>
            )
          }} />
      </Animated.View>
      <SharePosterModal visible={!!poster} data={poster} onClose={() => { setPoster(null) }} />
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', alignSelf: 'center', paddingTop: 6, gap: 4 },
  body: { flex: 1 },
  group: { minHeight: 48, flexDirection: 'row', gap: 3, alignItems: 'center' },
  groupName: { flex: 1, fontWeight: '700' },
  columns: { flexDirection: 'row', gap: 16 },
  summaryColumn: { flex: 1, justifyContent: 'center', gap: 32, paddingHorizontal: 22 },
  chartColumn: { flex: 1, marginTop: 4, paddingHorizontal: 22 },
  summary: { gap: 18, paddingHorizontal: 18, paddingTop: 15, paddingBottom: 20, marginTop: 4, borderRadius: 24, borderWidth: 0.75, overflow: 'hidden' },
  heroLight: { position: 'absolute', width: 520, height: 280 },
  warmLight: { left: -186, top: -104, transform: [{ rotate: '135deg' }] },
  coolLight: { right: -185, bottom: -100, tintColor: '#748AF0', transform: [{ rotate: '-45deg' }] },
  report: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  reportTitle: { flex: 1, fontWeight: '600', letterSpacing: -0.2 },
  plays: {
    flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 10, minHeight: 27, borderRadius: 15, borderWidth: 0.75,
  },
  metrics: { flexDirection: 'row', gap: 14, alignItems: 'flex-end' },
  duration: { flex: 1.65, gap: 5 },
  rule: { height: 42, width: StyleSheet.hairlineWidth, alignSelf: 'center' },
  trackCount: { flex: 1, gap: 5 },
  value: { fontWeight: '800', fontVariant: ['tabular-nums'], letterSpacing: -1.1, includeFontPadding: false },
  actions: { flexDirection: 'row', gap: 10, marginTop: 12 },
  action: { flex: 1 },
  disabled: { opacity: 0.45 },
  actionContent: { flexDirection: 'row', minHeight: 44, paddingHorizontal: 10, gap: 5, alignItems: 'center', justifyContent: 'center' },
  actionLabel: { flexShrink: 1, fontWeight: '600' },
  card: { flexDirection: 'row', flexWrap: 'wrap', gap: 20, padding: 16, marginTop: 16, borderWidth: 0.75 },
  section: { flexBasis: 248, flexGrow: 1, flexShrink: 1, gap: 10 },
  cardTitle: { fontWeight: '700', letterSpacing: -0.3 },
  chart: { flexDirection: 'row', gap: 4, paddingTop: 4 },
  metric: { flex: 1, gap: 6, alignItems: 'center' },
  pill: { width: 28, height: chartHeight, borderRadius: 14, overflow: 'hidden' },
  pillFill: { height: chartHeight, borderRadius: 14, overflow: 'hidden', alignItems: 'center' },
  capLight: { position: 'absolute', width: 28, height: 35, tintColor: '#FFFFFF', opacity: 0.48, transform: [{ rotate: '180deg' }] },
  cap: { marginTop: 3, width: 14, height: 5, borderRadius: 3, backgroundColor: '#FFFFFF66' },
  share: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  artistRow: { flexDirection: 'row', minHeight: 52, alignItems: 'center', gap: 10 },
  artist: { flex: 1, gap: 6 },
  artistName: { fontWeight: '600' },
  bar: { height: 4, borderRadius: 2, overflow: 'hidden' },
  fill: { height: 4, borderRadius: 2, minWidth: 3, opacity: 0.82 },
  artistShare: { minWidth: 42, textAlign: 'right' },
  heading: { marginTop: 15, marginBottom: 6, flexDirection: 'row', alignItems: 'center', gap: 10 },
  title: { flex: 1, fontWeight: '700', letterSpacing: -0.4 },
  empty: { paddingVertical: 34, textAlign: 'center', lineHeight: 23 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  badge: { width: 28, height: 28, borderRadius: 14, borderWidth: 0.75, borderColor: 'transparent', justifyContent: 'center' },
  rank: { textAlign: 'center', fontWeight: '700', fontVariant: ['tabular-nums'], includeFontPadding: false },
  cover: { borderRadius: 10, width: 44, height: 44, overflow: 'hidden' },
  round: { borderRadius: 22 },
  overlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,12,18,0.46)', alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', flex: 1, minHeight: 74, gap: 10 },
  text: { flex: 1, gap: 5 },
  name: { fontWeight: '600', letterSpacing: -0.2 },
  numbers: { alignItems: 'flex-end', gap: 4, width: '36%', maxWidth: 110 },
  number: { fontVariant: ['tabular-nums'] },
})
