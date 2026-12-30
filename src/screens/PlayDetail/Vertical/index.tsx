import { type ComponentProps, memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Animated, AppState, Pressable, StyleSheet, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import PagerView from 'react-native-pager-view'
import { useI18n } from '@/lang'
import { useFavorite } from '@/components/FavoriteButton'
import QuickToggleSourceModal, { type QuickToggleSourceModalType } from '@/components/QuickToggleSourceModal'
import AppIcon from '@/components/common/AppIcon'
import FluidBackdrop from '@/components/common/FluidBackdrop'
import Glass from '@/components/common/Glass'
import Text from '@/components/common/Text'
import { collectMusic } from '@/core/player/player'
import { useLrcSet } from '@/plugins/lyric'
import { useIsPlay, usePlayerMusicInfo, usePlayMusicInfo } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'
import commonState, { type InitState as CommonState } from '@/store/common/state'
import { usePlayerDrag, VerticalDrag } from '../PlayerSheet'
import { useSourceNotice } from '../components/QualityButton'
import Header, { thumbnail, TrackHeader } from './components/Header'
import Player, { MinimalTrackTitle, TrackTitle } from './Player'
import Cover from './Player/Cover'
import Lyric from './Lyric'
import Queue from './Queue'
import { useLyricMotion } from './useLyricMotion'

export type PlayerPanel = 'cover' | 'lyrics' | 'queue'
const AnimatedPager = Animated.createAnimatedComponent(PagerView)

export const ArtworkBackdrop = memo(() => {
  const { pic } = usePlayerMusicInfo()
  const playing = useIsPlay()
  return <FluidBackdrop pic={pic} playing={playing} />
})

const MinimalLyric = memo((props: ComponentProps<typeof Lyric>) => {
  const lines = useLrcSet()
  // Empty lyrics use musicInfo to show the rematch and source picker buttons.
  return <Lyric {...props} musicInfo={lines.length ? props.musicInfo : null} />
})

const SourceNotice = memo(() => {
  const { notice, fade } = useSourceNotice()
  if (!notice) return null
  return (
    <Animated.View pointerEvents="none" style={[styles.notice, { opacity: fade }]}>
      <Glass variant="chip" radius={16} />
      <AppIcon name="wave" size={16} />
      <Text size={12} numberOfLines={1} accessibilityLiveRegion="polite" style={styles.noticeLabel}>{notice.label}</Text>
    </Animated.View>
  )
})

const useCoverPress = (song: LX.Music.MusicInfo | null, panel: PlayerPanel, navigate: (panel: PlayerPanel) => void) => {
  const favorite = useFavorite(song?.id ?? null)
  const tapTimer = useRef<NodeJS.Timeout | null>(null)
  const heart = useRef(new Animated.Value(0)).current

  useEffect(() => () => {
    if (tapTimer.current != null) clearTimeout(tapTimer.current)
    tapTimer.current = null
    heart.setValue(0)
  }, [heart, panel, navigate, song?.id])

  const pressCover = () => {
    if (tapTimer.current == null) {
      tapTimer.current = setTimeout(() => {
        tapTimer.current = null
        navigate('lyrics')
      }, 220)
      return
    }
    clearTimeout(tapTimer.current)
    tapTimer.current = null
    if (!song) return
    haptic.confirm()
    if (!favorite) collectMusic()
    heart.setValue(0)
    Animated.sequence([
      Animated.timing(heart, { toValue: 1, duration: 190, useNativeDriver: true }),
      Animated.timing(heart, { toValue: 2, duration: 460, useNativeDriver: true }),
    ]).start()
  }

  return { favorite, heart, pressCover }
}

interface Props {
  componentId: string
  layout: 'narrow' | 'medium' | 'wide'
  compact: boolean
}

export default memo(({ componentId, layout, compact }: Props) => {
  const minimalMode = useSettingValue('common.minimalMode')
  const split = !minimalMode && layout != 'narrow'
  const t = useI18n()
  const pager = useRef<PagerView>(null)
  const drag = usePlayerDrag()
  const [frame, setFrame] = useState({ width: 0, height: 0 })
  const { musicInfo, listId } = usePlayMusicInfo()
  const song = musicInfo && 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
  const source = useRef<QuickToggleSourceModalType>(null)
  const toggleSource = useCallback(() => {
    if (song) source.current?.show({ musicInfo: song, listId: listId ?? undefined })
  }, [song, listId])
  const [lyrics, setLyrics] = useState(false)
  const [queue, setQueue] = useState(false)
  const [queueMounted, setQueueMounted] = useState(false)
  const [bottom, setBottom] = useState(0)
  const [progressHeight, setProgressHeight] = useState(0)
  const reduced = useReducedMotion()
  const panel = queue ? 'queue' : split || lyrics ? 'lyrics' : 'cover'

  const page = useMemo(() => {
    const position = new Animated.Value(0)
    const offset = new Animated.Value(0)
    return {
      progress: Animated.add(position, offset),
      jump: (index: number) => {
        position.setValue(index)
        offset.setValue(0)
        pager.current?.setPageWithoutAnimation(index)
      },
      onScroll: Animated.event([{ nativeEvent: { position, offset } }], { useNativeDriver: true }),
    }
  }, [])
  // Restoring an initial pager page doesn't always emit a native scroll event.
  const wasSplit = useRef(split)
  useLayoutEffect(() => {
    if (wasSplit.current == split) return
    wasSplit.current = split
    page.jump(!split && lyrics ? 1 : 0)
  }, [lyrics, page, split])
  const motion = useLyricMotion(page.progress, reduced)
  const reveal = useRef(new Animated.Value(0)).current
  const { selection, pageStyle, queueStyle } = useMemo(() => ({
    selection: {
      lyrics: Animated.multiply(split ? 1 : page.progress, Animated.subtract(1, reveal)),
      queue: reveal,
    },
    pageStyle: {
      opacity: reveal.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 0, 0] }),
      transform: [{ translateY: Animated.multiply(reveal, -14) }],
    },
    queueStyle: {
      opacity: reveal.interpolate({ inputRange: [0, 0.32, 1], outputRange: [0, 0, 1] }),
      transform: [{ translateY: reveal.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
    },
  }), [page, reveal, split])

  useEffect(() => {
    const toValue = queue ? 1 : 0
    if (reduced || !queueMounted) {
      reveal.setValue(toValue)
      return
    }
    const animation = Animated.spring(reveal, {
      toValue,
      stiffness: 350,
      damping: 31,
      mass: 0.86,
      overshootClamping: true,
      restSpeedThreshold: 0.12,
      restDisplacementThreshold: 0.004,
      useNativeDriver: true,
    })
    animation.start()
    return () => { animation.stop() }
  }, [queue, queueMounted, reduced, reveal])

  useEffect(() => {
    if (queue || !queueMounted) return
    const release = () => { setQueueMounted(false) }
    global.state_event.on('playMusicInfoChanged', release)
    return () => { global.state_event.off('playMusicInfoChanged', release) }
  }, [queue, queueMounted])

  const select = useCallback((next: PlayerPanel) => {
    haptic.tick()
    if (next == 'queue') {
      setQueueMounted(true)
      setQueue(!queue)
      return
    }
    setQueue(false)
    if (split) return
    const index = next == 'lyrics' ? 1 : 0
    if (queue || reduced) page.jump(index)
    else pager.current?.setPage(index)
  }, [page, queue, reduced, split])
  const { favorite, heart, pressCover } = useCoverPress(song, panel, select)

  const back = useCallback(() => {
    if (queue) setQueue(false)
    else if (motion.hidden) motion.restore()
    else if (!split && lyrics) select('cover')
    else void Navigation.dismissModal(componentId)
  }, [componentId, lyrics, motion, queue, select, split])

  useBackHandler(useCallback(() => {
    if (panel == 'cover' || (split && !queue) || commonState.componentIds.comment) return false
    back()
    return true
  }, [panel, back, queue, split]))

  useEffect(() => {
    if (panel != 'lyrics') return
    const update = (ids: CommonState['componentIds']) => {
      if (!ids.comment && AppState.currentState == 'active') screenkeepAwake()
      else screenUnkeepAwake()
    }
    update(commonState.componentIds)
    const listener = AppState.addEventListener('change', () => { update(commonState.componentIds) })
    global.state_event.on('componentIdsUpdated', update)
    return () => {
      global.state_event.off('componentIdsUpdated', update)
      listener.remove()
      screenUnkeepAwake()
    }
  }, [panel])

  const cover = (
    <View key="cover" collapsable={false} style={[styles.container, compact && styles.row, { paddingBottom: bottom }]}>
      <VerticalDrag style={styles.container} {...drag}>
        <Pressable style={styles.container} accessibilityRole="button"
          accessibilityLabel={t('now_lyrics')} onPress={pressCover}
          onLayout={({ nativeEvent: { layout } }) => { setFrame(layout) }} />
      </VerticalDrag>
      {song && (minimalMode
        ? <MinimalTrackTitle song={song} compact={compact} />
        : <TrackTitle song={song} listId={listId} compact={compact} favorite={favorite} onToggleSource={toggleSource} />)}
    </View>
  )
  // Keep the artwork outside the pager so it can travel into the lyric header.
  const artwork = frame.width > 0 && <Cover frame={frame} progress={page.progress} heart={heart} />
  const LyricPanel = minimalMode ? MinimalLyric : Lyric
  const lyric = <LyricPanel visible={panel == 'lyrics'} motion={motion} bottom={split ? 0 : Math.max(0, bottom - progressHeight)}
    musicInfo={musicInfo} onToggleSource={toggleSource} />
  const controls = <Player panel={panel} onSelect={select} selection={selection} motion={motion} split={split} compact={compact}
    minimalMode={minimalMode} song={song} bottom={bottom} onHeight={setBottom} onProgressHeight={setProgressHeight} />

  return (
    <View style={styles.container}>
      <ArtworkBackdrop />
      <View {...drag}>
        <Header back={back} />
        {!minimalMode && <SourceNotice />}
      </View>
      <View style={[styles.stage, split && styles.row]}>
        {split && <View style={layout == 'wide' ? styles.widePlayer : styles.mediumPlayer}>
          {bottom > 0 && cover}
          {artwork}
          {controls}
        </View>}
        <View style={styles.stage}>
          {split && <TrackHeader />}
          <View style={styles.stage}>
            <Animated.View style={[styles.container, pageStyle]} pointerEvents={queue ? 'none' : 'auto'} importantForAccessibility={queue ? 'no-hide-descendants' : 'auto'}>
              {split ? lyric : bottom > 0 && <>
                <AnimatedPager style={styles.container} ref={pager} initialPage={lyrics ? 1 : 0} offscreenPageLimit={1}
                  overScrollMode="never" onPageScroll={page.onScroll}
                  onPageSelected={({ nativeEvent }) => { setLyrics(nativeEvent.position == 1) }}>
                  {cover}
                  <View key="lyrics" collapsable={false}>
                    {minimalMode
                      ? <VerticalDrag {...drag}>
                        <Pressable accessibilityRole="button" accessibilityLabel={t('back')} style={styles.lyricHeader} onPress={() => { select('cover') }}>
                          {song && <MinimalTrackTitle song={song} compact />}
                        </Pressable>
                      </VerticalDrag>
                      : <TrackHeader onCover={() => { select('cover') }} />}
                    {lyric}
                  </View>
                </AnimatedPager>
                {artwork}
              </>}
            </Animated.View>
            {queueMounted && <Animated.View pointerEvents={queue ? 'auto' : 'none'} importantForAccessibility={queue ? 'auto' : 'no-hide-descendants'}
              style={[StyleSheet.absoluteFill, { bottom: split ? 0 : bottom }, queueStyle]}>
              {!split && !minimalMode && <TrackHeader />}
              <Queue />
            </Animated.View>}
            {!split && controls}
          </View>
        </View>
      </View>
      {!minimalMode && <QuickToggleSourceModal ref={source} />}
    </View>
  )
})

const styles = StyleSheet.create({
  container: { flex: 1 },
  stage: { flex: 1, overflow: 'hidden' },
  row: { flexDirection: 'row' },
  lyricHeader: { flexDirection: 'row', minHeight: thumbnail.size + 2 * thumbnail.top, paddingLeft: thumbnail.left + thumbnail.size + 12, marginBottom: 12 },
  mediumPlayer: { width: '50%' },
  widePlayer: { width: '46%' },
  notice: { position: 'absolute', alignSelf: 'center', bottom: 6, maxWidth: '90%', paddingHorizontal: 12, height: 32, flexDirection: 'row', alignItems: 'center', gap: 6 },
  noticeLabel: { flexShrink: 1, fontWeight: '600', fontVariant: ['tabular-nums'] },
})
