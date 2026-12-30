import { Fragment, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated, RefreshControl, StyleSheet, useAnimatedValue, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { GLASS_RADII, useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import StaggerReveal from '@/components/common/StaggerReveal'
import { FeaturedSkeleton, Skeleton } from '@/components/common/Skeleton'
import SpringPressable from '@/components/common/SpringPressable'
import { useDockInset } from '@/components/BottomDock'
import Text from '@/components/common/Text'
import { coverUrl } from '@/utils/cover'
import { setNavActiveId } from '@/core/common'
import { getDayPeriod, useHomeLayout, type HomeSectionId } from '@/core/homeLayout'
import { useDownloadedSongs } from '@/core/music/offline'
import { getTasteSeedSync } from '@/core/music/tasteOnboarding'
import { useRecentTracks } from '@/core/player/recent'
import { buildMoodScenes, buildWarmTips, getSolarTermSnapshot, pickLocaleText, type ParticleKind } from '@/core/solarTerms'
import { useHomeWeather } from '@/core/weather'
import { getData, saveData } from '@/plugins/storage'
import { useStatusbarHeight } from '@/store/common/hook'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useNetworkState } from '@/utils/network'
import { useResponsive } from '@/utils/responsive'
import { isIOS, toast } from '@/utils/tools'
import { useI18n } from '@/lang'
import { ImmersiveTodayContext } from '../../Vertical/Header'
import RecentTracks, { AlbumRail } from '../RecentTracks'
import TrackCollection, { playCollection, RecentCollection } from '../TrackCollection'
import AlmanacSheet from './AlmanacSheet'
import AtmosphereCard from './AtmosphereCard'
import AtmosphereHeader from './AtmosphereHeader'
import ClassicHeader from './ClassicHeader'
import CompactBar from './CompactBar'
import ContinueCard from './ContinueCard'
import CoverWash from './CoverWash'
import DailyCard from './DailyCard'
import HomeEditSheet, { featuredCounts, featuredSorts, type FeaturedPreferences } from './HomeEditSheet'
import MoodRail from './MoodRail'
import TimeMachineCard from './TimeMachineCard'
import useDailyMix from './useDailyMix'
import Card from './Card'
import Featured from './Featured'
import Heading from './Heading'
import Intro from './Intro'
import NewReleases from './NewReleasesSection'
import RadioButton from './RadioButton'
import useRadio from './useRadio'
import RetryCard from './RetryCard'
import useHomeFeed from './useHomeFeed'
import WeatherCanvas from './WeatherCanvas'

const preferenceKey = 'home.today.cards'
const defaults: FeaturedPreferences = { sort: 'hot', count: 3 }

const Today = () => {
  const layout = useHomeLayout()
  const { homeStyle, showSeasonal, weatherEffects } = layout
  const isSeasonal = homeStyle == 'seasonal'
  const isAtmosphere = homeStyle == 'atmosphere'
  const isClassic = homeStyle == 'classic'
  const effectiveSeasonal = isSeasonal && showSeasonal
  const showEffects = !isClassic && weatherEffects && (isAtmosphere || showSeasonal)
  const immersive = useContext(ImmersiveTodayContext)
  const statusBarHeight = useStatusbarHeight()
  const topInset = immersive ? statusBarHeight : 0
  const { isWide, isTablet, contentMaxWidth, gutter } = useResponsive()
  const [editing, setEditing] = useState(false)
  const [almanacOpen, setAlmanacOpen] = useState(false)
  const [snowReset, setSnowReset] = useState(0)
  const onEdit = () => {
    haptic.tick()
    setEditing(true)
  }
  const onOpenAlmanac = () => {
    haptic.tick()
    setAlmanacOpen(true)
  }
  const scroll = useRef<ScrollView>(null)
  const scrollY = useAnimatedValue(0)
  const [compact, setCompact] = useState(false)
  const compactRef = useRef(false)
  const compactThresholdRef = useRef(effectiveSeasonal ? 112 : 64)
  compactThresholdRef.current = effectiveSeasonal ? 112 : 64
  // The floating capsule needs real touch handling, so the threshold is tracked on the JS side too.
  const onScrollJs = useRef((event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const next = event.nativeEvent.contentOffset.y > compactThresholdRef.current
    if (next == compactRef.current) return
    compactRef.current = next
    setCompact(next)
  }).current
  const reduced = useReducedMotion()
  const inset = useDockInset()
  const contentTop = (isIOS ? 0 : topInset) + (immersive ? 8 : 0)
  const contentBottom = (isIOS ? 0 : inset) + 24
  const { theme, accent, surface, radii, hairline, specularTop } = useGlassColors()
  const t = useI18n()
  const { connected, refresh: refreshNetwork } = useNetworkState()
  const downloads = useDownloadedSongs()
  const current = usePlayerMusicInfo()
  const [preferences, setPreferences] = useState<FeaturedPreferences>()
  const count = preferences?.count ?? defaults.count
  const feed = useHomeFeed(preferences?.sort, count)
  const { refresh: refreshFeed } = feed
  const recent = useRecentTracks()
  const { mix, artist, nextArtist, loading } = useDailyMix(feed.day, feed.visible && connected, feed.songs, recent)
  const weatherState = useHomeWeather(connected && (effectiveSeasonal || showEffects))
  const { refresh: refreshWeather } = weatherState
  const snapshot = useMemo(() => {
    const [y, m, d] = feed.day.split('-').map(Number)
    return getSolarTermSnapshot(y && m && d ? new Date(Date.UTC(y, m - 1, d, 4)) : new Date())
  }, [feed.day])
  const period = getDayPeriod()
  const weatherKind = weatherState.weather?.kind
  const scenes = useMemo(() => buildMoodScenes({ period, snapshot, weatherKind }), [period, snapshot, weatherKind])
  const warmTipItems = useMemo(() => buildWarmTips({ period, snapshot, weatherKind }), [period, snapshot, weatherKind])
  const warmTips = warmTipItems.map(item => pickLocaleText(item))
  const occasion = snapshot.festival ?? snapshot.current
  const seasonTint = theme.isDark ? occasion.accentDark : occasion.accentLight
  const particleMode: ParticleKind = weatherKind == 'rain' || weatherKind == 'storm'
    ? 'rain'
    : weatherKind == 'snow'
      ? 'snow'
      : weatherKind == 'fog'
        ? 'mist'
        : occasion.particle == 'snow'
          ? 'snow'
          : weatherKind == 'clear'
            ? (period == 'night' ? 'stars' : 'sunbeam')
            : occasion.particle
  const [opened, setOpened] = useState<'daily' | 'recent' | 'offline' | { id: string, title: string, tracks: LX.Music.MusicInfoOnline[] }>()
  const active = feed.visible && !opened && !editing && !almanacOpen
  const animate = active && !reduced

  const refresh = useCallback(() => {
    refreshNetwork()
    setSnowReset(n => n + 1)
    if (connected) {
      refreshFeed()
      refreshWeather()
    }
  }, [connected, refreshNetwork, refreshFeed, refreshWeather])

  const scrollToTop = useCallback(() => {
    scroll.current?.scrollTo({ y: 0, animated: !reduced })
  }, [reduced])

  useEffect(() => {
    const onReselect = (tab: string) => {
      if (tab != 'nav_today') return
      setOpened(undefined)
      scrollY.stopAnimation(y => {
        if (y > 20) scrollToTop()
        else refresh()
      })
    }
    global.app_event.on('scrollToTopOrRefresh', onReselect)
    return () => { global.app_event.off('scrollToTopOrRefresh', onReselect) }
  }, [refresh, scrollToTop, scrollY])

  const wasOffline = useRef(false)
  useEffect(() => {
    if (!connected) wasOffline.current = true
    else if (feed.visible && wasOffline.current) {
      wasOffline.current = false
      refreshFeed(false)
    }
  }, [connected, feed.visible, refreshFeed])

  useEffect(() => {
    void getData<FeaturedPreferences>(preferenceKey).then(saved => {
      setPreferences(saved && featuredSorts.includes(saved.sort) && featuredCounts.includes(saved.count) ? saved : defaults)
    }).catch(() => {
      setPreferences(defaults)
      toast(global.i18n.t('today_pref_error'))
    })
  }, [])

  const updatePreferences = (next: FeaturedPreferences) => {
    setPreferences(next)
    void saveData(preferenceKey, next).catch(() => { toast(t('today_save_error')) })
  }

  const picks = feed.playlists.slice(0, count)
  const more = feed.playlists.slice(count, count + 8)
  const dailyId = `daily__${mix?.day}`
  const radioTracks = !connected ? downloads : mix?.tracks.length ? mix.tracks : feed.songs
  const radio = useRadio(radioTracks, connected)
  const washPic = [current.pic, mix?.tracks[0]?.meta.picUrl, recent[0]?.meta.picUrl].find(Boolean)
  const openDaily = () => { setOpened('daily') }
  const collection = opened == 'daily'
    ? mix && { id: dailyId, title: t(mix.day == feed.day ? 'daily_title' : 'daily_cached'), tracks: mix.tracks }
    : opened == 'offline' ? { id: 'offline', title: t('music_saved'), tracks: downloads } : opened
  const artistTitle = artist ? t('daily_liked', { name: artist.name }) : ''
  const discover = (
    <SpringPressable accessibilityRole="button" contentStyle={styles.link} onPress={() => { setNavActiveId('nav_songlist') }}>
      <Text size={13.5} style={styles.name} color={accent}>{t('library_discover_songlists')}</Text>
      <AppIcon name="chevron-right" color={accent} size={14} />
    </SpringPressable>
  )

  const daily = mix && mix.tracks.length >= 2
    ? <Intro>
        <DailyCard animate={animate} day={mix.day} tracks={mix.tracks} genre={mix.genre} personalized={mix.personalized}
          previous={mix.day != feed.day} onOpen={openDaily} onEdit={onEdit}
          compact={isClassic}
          stamp={effectiveSeasonal && snapshot.stampText ? pickLocaleText(snapshot.stampText) : undefined}
          snowing={showEffects && particleMode == 'snow'}
          snowResetKey={snowReset}
          reduced={reduced}
          scrollY={reduced ? undefined : scrollY}
          onPlay={() => {
            haptic.confirm()
            playCollection(dailyId, mix.tracks)
          }} />
      </Intro>
    : connected && !feed.failed && (feed.loading || loading) && <Skeleton style={isClassic ? styles.compactDailySkeleton : styles.dailySkeleton} />
  const visibleOrder = useMemo(() => {
    if (!isClassic || !layout.orderedVisible.includes('featured')) return layout.orderedVisible
    return ['featured' as HomeSectionId, ...layout.orderedVisible.filter(id => id != 'featured')]
  }, [isClassic, layout.orderedVisible])
  const showDaily = visibleOrder.includes('daily')
  const companions = visibleOrder.filter(id => id == 'continue' || id == 'timemachine')
  const paired = isTablet && companions.length == 2
  const sections: Record<HomeSectionId, () => ReactNode> = {
    continue: () => <ContinueCard onEdit={onEdit} paired={paired} />,
    daily: () => (
      <>
        {(isClassic || !isTablet) && daily && <View style={isClassic ? styles.compactDaily : styles.daily}>{daily}</View>}
        {!daily && connected && !feed.failed && <RetryCard message={t('daily_empty')} onRetry={() => { refreshFeed() }} />}
        {artist && <View>
          <Heading onEdit={onEdit} title={artistTitle} onPress={() => { setOpened({ id: 'artist__' + artist.name, title: artistTitle, tracks: artist.tracks }) }}>
            {nextArtist && <SpringPressable accessibilityRole="button" accessibilityLabel={t('daily_next_artist')} contentStyle={styles.cycle}
              onPress={() => {
                haptic.tick()
                nextArtist()
              }}>
              <AppIcon name="refresh" size={16} color={accent} />
            </SpringPressable>}
          </Heading>
          <AlbumRail key={artist.name}>
            {size => artist.tracks.slice(0, 8).map((item, index) => (
              <SpringPressable key={item.id} accessibilityRole="button" contentStyle={[styles.release, { width: size }]}
                onPress={() => {
                  haptic.tick()
                  playCollection('artist__' + artist.name, artist.tracks, index, artist.name)
                }}>
                <Image url={coverUrl(item.meta.picUrl, isWide ? 480 : 220)} style={[styles.album, { borderColor: hairline }]} />
                <Text numberOfLines={1} size={14.5} style={styles.name}>{item.name}</Text>
              </SpringPressable>
            ))}
          </AlbumRail>
        </View>}
      </>
    ),
    timemachine: () => <TimeMachineCard onEdit={onEdit} paired={paired} />,
    recent: () => recent.length > 0 && (
      <>
        <Heading onEdit={onEdit} title={t('home_recent')} subtitle={t('library_count', { n: recent.length })} onPress={() => { setOpened('recent') }} />
        <RecentTracks limit={12} />
      </>
    ),
    featured: () => (
      <>
        <Heading
          title={t(isClassic ? 'home_featured' : 'home_section_featured')}
          subtitle={!isClassic && preferences ? t(preferences.sort == 'hot' ? 'songlist_hot' : 'songlist_new') : undefined}
          onPress={() => { setNavActiveId('nav_songlist') }}
          onEdit={onEdit}
        >
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={t('today_customize')}
            scaleTo={0.9}
            contentStyle={styles.customize}
            onPress={onEdit}
            disabled={!preferences}
          >
            <AppIcon name="sliders" color={theme['c-650']} size={18} />
          </SpringPressable>
        </Heading>
        {picks.length
          ? <Featured items={picks} active={active} />
          : connected && feed.loading && (isWide
            ? <View style={styles.bento}>
                {Array.from({ length: count == 1 ? 1 : 3 }, (_, i) => <Skeleton key={i} style={styles.featuredSkeleton} />)}
              </View>
            : <View style={{ marginHorizontal: -gutter }}><FeaturedSkeleton /></View>)}
        {!recent.length && more.length > 0 && <>
          <Heading onEdit={onEdit} title={t(preferences?.sort == 'hot' ? 'home_hot' : 'nav_songlist')} onPress={() => { setNavActiveId('nav_songlist') }} />
          <AlbumRail>{size => more.map(item => <Card item={item} key={item.id} width={size} thumbnail />)}</AlbumRail>
        </>}
      </>
    ),
    newReleases: () => <NewReleases key={feed.day} feed={feed} connected={connected} onEdit={onEdit} />,
  }

  return (
    <View style={styles.page}>
      {isSeasonal && <CoverWash pic={washPic} fallbackColor={effectiveSeasonal ? seasonTint : undefined} immersive={immersive} scrollY={scrollY} reduced={reduced} />}
      {showEffects && <WeatherCanvas mode={particleMode} tint={seasonTint} active={active} reduced={reduced} scrollY={scrollY} />}
      <Animated.ScrollView
        ref={scroll}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: true, listener: onScrollJs })}
        scrollEventThrottle={16}
        pointerEvents={opened ? 'none' : 'auto'} importantForAccessibility={opened ? 'no-hide-descendants' : 'auto'}
        automaticallyAdjustContentInsets={false}
        contentInsetAdjustmentBehavior="never"
        style={[styles.page, isIOS && { marginTop: topInset, marginBottom: inset }]}
        contentContainerStyle={[styles.content, { maxWidth: contentMaxWidth, paddingHorizontal: gutter, paddingTop: contentTop, paddingBottom: contentBottom }]}
        showsVerticalScrollIndicator={false}
        refreshControl={<RefreshControl refreshing={connected && feed.refreshing} onRefresh={refresh} colors={[accent]} progressViewOffset={isIOS ? 0 : topInset + 12} />}
      >
        {!isSeasonal && immersive && <ClassicHeader onRefresh={refresh} onEdit={onEdit} />}
        {!isClassic && (
          <View style={isTablet && styles.bento}>
            <View style={isTablet && styles.welcome}>
              <Intro>
                <Animated.View style={[styles.expand, !reduced && {
                  opacity: scrollY.interpolate({ inputRange: [0, effectiveSeasonal ? 108 : 88], outputRange: [1, 0.35], extrapolate: 'clamp' }),
                  transform: [
                    { translateY: scrollY.interpolate({ inputRange: [0, effectiveSeasonal ? 108 : 88], outputRange: [0, -10], extrapolate: 'clamp' }) },
                  ],
                }]}>
                  {isAtmosphere
                    ? <AtmosphereCard
                        animate={animate}
                        onEdit={onEdit}
                        onOpenDaily={showDaily && mix?.day == feed.day && mix.tracks.length >= 2 ? openDaily : undefined}
                      />
                    : <>
                        <AtmosphereHeader
                          snapshot={snapshot}
                          weather={weatherState.weather}
                          tips={warmTips}
                          showSeasonal={showSeasonal}
                          active={active}
                          reduced={reduced}
                          onOpenAlmanac={onOpenAlmanac}
                          onEdit={onEdit}
                          action={<RadioButton radio={radio} />}
                        />
                        {showSeasonal && <MoodRail scenes={scenes} connected={connected} />}
                      </>}
                </Animated.View>
              </Intro>
            </View>
            {isTablet && showDaily && daily && <View style={styles.grow}>{daily}</View>}
          </View>
        )}
        {!connected && (
          <View style={styles.banner}>
            <Glass radius={radii.card} variant="bar" />
            <AppIcon name="wifi" color={theme['c-650']} size={18} />
            <Text accessibilityLiveRegion="polite" style={styles.grow} size={13.5} color={theme['c-750']}>{t('offline_banner_title')}</Text>
            <SpringPressable accessibilityRole="button" contentStyle={styles.link} onPress={() => { setOpened('offline') }}>
              <Text size={13.5} style={styles.name} color={accent}>{t('offline_banner_action')}</Text>
              <AppIcon name="chevron-right" color={accent} size={14} />
            </SpringPressable>
          </View>
        )}
        {!visibleOrder.includes('featured') && <View style={styles.discover}>{discover}</View>}
        {visibleOrder.map((id, index) => {
          if (paired && id == companions[1]) return null
          if (paired && id == companions[0]) {
            return <StaggerReveal key="listening" index={index + 1}>
              <View style={styles.bento}>
                {companions.map(key => <Fragment key={key}>{sections[key]()}</Fragment>)}
              </View>
            </StaggerReveal>
          }
          return <StaggerReveal key={id} index={index + 1} style={isClassic && index == 0 ? styles.classicFirst : undefined}>{sections[id]()}</StaggerReveal>
        })}
        {connected && feed.failed && <RetryCard message={t('home_retry')} onRetry={() => { refreshFeed() }} />}
        <SpringPressable
          accessibilityRole="button"
          scaleTo={0.96}
          style={styles.footer}
          contentStyle={[styles.footerAction, { backgroundColor: surface, borderColor: hairline, borderTopColor: specularTop, borderRadius: radii.pill }]}
          onPress={onEdit}
        >
          <AppIcon name="edit" size={14.5} color={theme['c-650']} accessible={false} />
          <Text size={13} color={theme['c-650']} style={styles.footerLabel}>{t('home_edit_title')}</Text>
        </SpringPressable>
      </Animated.ScrollView>
      {isSeasonal && !opened && <CompactBar scrollY={scrollY} shown={compact} radio={radio} reduced={reduced} showSeasonal={showSeasonal} topInset={topInset} onScrollTop={scrollToTop} />}
      <HomeEditSheet
        visible={editing}
        layout={layout}
        preferences={preferences}
        onChangePreferences={updatePreferences}
        onClose={() => { setEditing(false) }}
      />
      {effectiveSeasonal && (
        <AlmanacSheet
          visible={almanacOpen}
          onClose={() => { setAlmanacOpen(false) }}
          snapshot={snapshot}
          weatherState={weatherState}
          primaryScene={scenes[0]}
        />
      )}
      {collection && (
        <View style={[StyleSheet.absoluteFill, immersive && { paddingTop: statusBarHeight, backgroundColor: theme['c-content-background'] }]}>
          <View style={styles.page}>
            {collection == 'recent'
              ? <RecentCollection owner="nav_today" tracks={recent} onBack={() => { setOpened(undefined) }} />
              : <TrackCollection {...collection} owner="nav_today" onBack={() => { setOpened(undefined) }} />}
          </View>
        </View>
      )}
    </View>
  )
}

export default () => {
  const completed = useSettingValue('onboarding.tasteCompleted')
  const seed = getTasteSeedSync()
  // useDailyMix caches its profile and mix on mount. Only a saved seed needs a new profile.
  return <Today key={completed && (seed.artists.length || seed.genres.length) ? 'personalized' : 'initial'} />
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: { width: '100%', alignSelf: 'center' },
  bento: { flexDirection: 'row', gap: 16 },
  welcome: { flex: 1.05 },
  expand: { flexGrow: 1 },
  footer: { alignSelf: 'center', marginTop: 28 },
  footerAction: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 38, paddingHorizontal: 16, borderWidth: StyleSheet.hairlineWidth },
  footerLabel: { fontWeight: '600' },
  banner: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 14, paddingLeft: 14, paddingRight: 8, paddingVertical: 2 },
  grow: { flex: 1 },
  link: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 4 },
  discover: { alignSelf: 'flex-end', marginRight: -4 },
  daily: { marginTop: 14 },
  compactDaily: { marginTop: 18 },
  classicFirst: { marginTop: -14 },
  dailySkeleton: { flexGrow: 1, minHeight: 168, borderRadius: GLASS_RADII.card },
  compactDailySkeleton: { flexGrow: 1, minHeight: 72, borderRadius: GLASS_RADII.card },
  featuredSkeleton: { flex: 1, height: 192, borderRadius: GLASS_RADII.card },
  customize: { minWidth: 40, minHeight: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 10 },
  release: { gap: 8 },
  album: { width: '100%', aspectRatio: 1, borderRadius: 14, borderWidth: StyleSheet.hairlineWidth },
  cycle: { flexDirection: 'row', minHeight: 40, minWidth: 40, justifyContent: 'center', alignItems: 'center', gap: 5, paddingHorizontal: 10 },
  name: { fontWeight: '600', letterSpacing: -0.15 },
})
