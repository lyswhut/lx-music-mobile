import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, Keyboard, PanResponder, Pressable, StyleSheet, useAnimatedValue, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useHorizontalMode, useKeyboard } from '@/utils/hooks'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { usePlayBarSessionActive } from '@/core/init/player/playInfo'
import { playNext, playPrev } from '@/core/player/player'
import { getList } from '@/core/player/playInfo'
import { COMPONENT_IDS } from '@/config/constant'
import { navigations, screenNames } from '@/navigation'
import { useBufferProgress } from '@/plugins/player'
import { setPlayerCoverOrigin } from '@/screens/PlayDetail/PlayerSheet'
import MiniQuickPanel from '@/components/player/MiniQuickPanel'
import { usePageVisible } from '@/store/common/hook'
import { useIsPlay, usePlayerMusicInfo, useProgress, useStatusText } from '@/store/player/hook'
import playerState from '@/store/player/state'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import PlayButton from '@/components/player/PlayButton'
import Progress, { ProgressPlain } from '@/components/player/Progress'
import { useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'
import Pic from './components/Pic'
import Title from './components/Title'
import { useSettingValue } from '@/store/setting/hook'

const SKIP_DISTANCE = 46
const OPEN_DISTANCE = 36
const MAX_LIFT = 60
const SWIPE_SCALE = 0.45
const HINT_WIDTH = SKIP_DISTANCE * SWIPE_SCALE
const ENTRY_OFFSET = 16

const BarProgress = memo(({ isHome }: { isHome: boolean }) => {
  const [visible, setVisible] = useState(true)
  usePageVisible([COMPONENT_IDS.home], setVisible)
  const { nowPlayTime, maxPlayTime } = useProgress(!isHome || visible)
  const buffered = useBufferProgress()
  const { divider, radii } = useGlassColors()
  const Track = useSettingValue('common.allowProgressBarSeek') ? Progress : ProgressPlain
  const progress = maxPlayTime > 0 ? Math.min(1, Math.max(0, nowPlayTime / maxPlayTime)) : 0

  return (
    <View style={[styles.progress, { left: radii.pill, right: radii.pill }]}>
      <View pointerEvents="none" style={[styles.track, { backgroundColor: divider }]} />
      <Track progress={progress} duration={maxPlayTime} buffered={buffered} paddingTop={6} />
    </View>
  )
})

const currentTrack = () => ({
  id: playerState.musicInfo.id,
  list: playerState.playInfo.playerListId,
  index: playerState.playInfo.playerPlayIndex,
})

const trackDirection = (from: ReturnType<typeof currentTrack>, to: ReturnType<typeof currentTrack>) => {
  if (from.list != to.list || from.index < 0 || to.index < 0) return 1
  const history = playerState.playedList
  if (history.length) {
    const next = history.findIndex(item => item.musicInfo.id == to.id)
    return next >= 0 && next < history.findIndex(item => item.musicInfo.id == from.id) ? -1 : 1
  }
  const last = getList(to.list).length - 1
  if (from.index == last && to.index == 0) return 1
  if (last > 1 && from.index == 0 && to.index == last) return -1
  return to.index < from.index ? -1 : 1
}

interface Props {
  isHome?: boolean
  live?: boolean
  keepVisible?: boolean
  hidden?: boolean
}

export default memo((props: Props) => {
  const [showPanel, setShowPanel] = useState(false)
  const open = useCallback(() => {
    Keyboard.dismiss()
    setShowPanel(true)
  }, [])
  useEffect(() => {
    // The home dock stays mounted underneath pushed playlist screens.
    if (!props.isHome) return
    global.app_event.on('openMiniQuickPanel', open)
    return () => { global.app_event.off('openMiniQuickPanel', open) }
  }, [open, props.isHome])

  return (
    <>
      <PlayerBar {...props} onLongPress={() => {
        haptic.longPress()
        open()
      }} />
      {showPanel && <MiniQuickPanel onClose={() => { setShowPanel(false) }} />}
    </>
  )
})

const PlayerBar = ({ isHome = false, live = false, keepVisible = false, hidden = false, onLongPress }: Props & { onLongPress: () => void }) => {
  const { keyboardShown } = useKeyboard()
  const isHorizontalMode = useHorizontalMode()
  const reduced = useReducedMotion()
  const autoHidePlayBar = useSettingValue('common.autoHidePlayBar')
  const musicInfo = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const sessionActive = usePlayBarSessionActive()
  const status = useStatusText()
  const { accent, theme, radii } = useGlassColors()
  const artRadius = isPlay ? 8 : 10
  const t = useI18n()
  const [pressed, setPressed] = useState(false)
  const swipeX = useAnimatedValue(0, { useNativeDriver: true })
  const swipeY = useAnimatedValue(0, { useNativeDriver: true })
  const entryX = useAnimatedValue(0, { useNativeDriver: true })
  const entry = useMemo(() => ({
    transform: [{ translateX: entryX }],
    opacity: entryX.interpolate({ inputRange: [-ENTRY_OFFSET, 0, ENTRY_OFFSET], outputRange: [0, 1, 0] }),
  }), [entryX])
  const hints = useMemo(() => ({
    prev: swipeX.interpolate({ inputRange: [0, HINT_WIDTH], outputRange: [0, 0.8], extrapolate: 'clamp' }),
    next: swipeX.interpolate({ inputRange: [-HINT_WIDTH, 0], outputRange: [0.8, 0], extrapolate: 'clamp' }),
  }), [swipeX])
  const lift = useMemo(() => ({
    elevation: swipeY.interpolate({ inputRange: [-MAX_LIFT, 0], outputRange: [18, 6], extrapolate: 'clamp' }),
    transform: [
      { translateY: swipeY },
      { scale: swipeY.interpolate({ inputRange: [-MAX_LIFT, 0], outputRange: [1.035, 1], extrapolate: 'clamp' }) },
    ],
  }), [swipeY])
  const modeRef = useRef<'x' | 'y' | null>(null)
  const triggeredRef = useRef(false)
  const expanding = useRef(false)
  const cover = useRef<View>(null)
  const startY = useRef(0)
  const pendingSkip = useRef<{ direction: 1 | -1 }>()
  const skip = useCallback((direction: 1 | -1) => {
    const command = { direction }
    pendingSkip.current = command
    void (direction == 1 ? playNext() : playPrev()).finally(() => {
      if (pendingSkip.current == command) pendingSkip.current = undefined
    })
  }, [])

  useEffect(() => {
    if (reduced) {
      entryX.setValue(0)
      return
    }
    // musicToggled fires after both the track metadata and the queue index have changed.
    let previous = currentTrack()
    const enter = () => {
      const from = previous
      previous = currentTrack()
      const direction = pendingSkip.current?.direction
      pendingSkip.current = undefined
      if (!from.id || from.id == previous.id) return
      if (direction != null || !modeRef.current) swipeX.setValue(0)
      entryX.setValue((direction ?? trackDirection(from, previous)) * ENTRY_OFFSET)
      Animated.timing(entryX, {
        toValue: 0, duration: 220, easing: Easing.out(Easing.cubic), useNativeDriver: true, isInteraction: false,
      }).start()
    }
    global.app_event.on('musicToggled', enter)
    return () => { global.app_event.off('musicToggled', enter) }
  }, [entryX, reduced, swipeX])

  useEffect(() => {
    // Keep the cover at the release point until the native transition has taken over.
    const listener = Navigation.events().registerComponentDidAppearListener(({ componentName }) => {
      if (!expanding.current || componentName != screenNames.PLAY_DETAIL_SCREEN) return
      expanding.current = false
      if (reduced) swipeY.setValue(0)
      else Animated.spring(swipeY, { toValue: 0, stiffness: 340, damping: 32, useNativeDriver: true }).start()
    })
    return () => { listener.remove() }
  }, [reduced, swipeY])

  const open = useCallback(() => {
    if (expanding.current) return
    expanding.current = true
    if (reduced || isHorizontalMode) {
      navigations.showPlayDetailScreen(reduced)
      return
    }
    // The portrait pager measures its artwork after navigation's shared-element lookup.
    cover.current!.measureInWindow((x, y, width, height) => {
      setPlayerCoverOrigin({ x: x + width / 2, y: y + height / 2, size: width })
      navigations.showPlayDetailScreen(true)
    })
  }, [isHorizontalMode, reduced])

  const restore = useCallback(() => {
    const offset = modeRef.current == 'y' ? swipeY : swipeX
    modeRef.current = null
    setPressed(false)
    if (reduced) offset.setValue(0)
    else Animated.spring(offset, { toValue: 0, stiffness: 420, damping: 28, mass: 0.65, useNativeDriver: true }).start()
  }, [reduced, swipeX, swipeY])

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
      startY.current = nativeEvent.pageY
      return false
    },
    onMoveShouldSetPanResponder: (_, g) => {
      const ax = Math.abs(g.dx)
      const ay = Math.abs(g.dy)
      if (ax > 14 && ax > ay * 1.35) {
        modeRef.current = 'x'
        return true
      }
      if (g.dy < -14 && ay > ax * 1.35) {
        modeRef.current = 'y'
        return true
      }
      return false
    },
    onPanResponderGrant: () => {
      triggeredRef.current = false
      setPressed(true)
    },
    onPanResponderMove: ({ nativeEvent }, g) => {
      if (modeRef.current == 'y') {
        const distance = Math.max(0, startY.current - nativeEvent.pageY)
        if (!reduced) swipeY.setValue(-MAX_LIFT * distance / (MAX_LIFT + distance))
        if (!triggeredRef.current && distance >= OPEN_DISTANCE) {
          triggeredRef.current = true
          haptic.tick()
        }
      } else {
        swipeX.setValue(Math.max(-52, Math.min(52, g.dx * SWIPE_SCALE)))
        if (!triggeredRef.current && Math.abs(g.dx) > SKIP_DISTANCE) {
          triggeredRef.current = true
          haptic.tick()
        }
      }
    },
    onPanResponderRelease: ({ nativeEvent }, g) => {
      if (modeRef.current == 'y') {
        if (startY.current - nativeEvent.pageY >= OPEN_DISTANCE || g.vy < -0.5) {
          modeRef.current = null
          setPressed(false)
          haptic.impact()
          open()
          return
        }
      } else {
        if (g.dx < -SKIP_DISTANCE || g.vx < -0.55) {
          haptic.impact()
          skip(1)
        } else if (g.dx > SKIP_DISTANCE || g.vx > 0.55) {
          haptic.impact()
          skip(-1)
        }
      }
      restore()
    },
    onPanResponderTerminate: restore,
  }), [open, reduced, restore, skip, swipeX, swipeY])

  if (!musicInfo.id || (!sessionActive && !isPlay) || hidden || (!keepVisible && autoHidePlayBar && keyboardShown)) return null

  return (
    <Animated.View
      style={[
        styles.container,
        lift,
        {
          marginHorizontal: isHome && isHorizontalMode ? 16 : 0,
          shadowColor: theme.isDark ? '#000000' : '#343442',
          shadowOpacity: theme.isDark ? 0.28 : 0.16,
          borderRadius: radii.pill,
        },
      ]}
    >
      <Glass radius={radii.pill} variant="bar" pressed={pressed} live={live} />
      <View pointerEvents="none" style={[styles.rim, { borderColor: theme['c-border-background'], borderRadius: radii.pill }]} />
      <View style={styles.infoWrap} {...pan.panHandlers}>
        <Animated.View style={{ flex: 1, transform: [{ translateX: swipeX }] }}>
          <Animated.View pointerEvents="none" accessibilityLabel={t('player_bar_prev')} style={[styles.hint, { right: '100%', opacity: hints.prev }]}>
            <AppIcon name="prev" filled size={15} color={accent} />
          </Animated.View>
          <Pressable style={styles.pressable} onPress={() => {
            haptic.tick()
            open()
          }} onLongPress={onLongPress}>
            {({ pressed: touching }) => (
              <Animated.View style={[styles.info, entry]}>
                <View ref={cover} collapsable={false} style={{ overflow: 'hidden', borderRadius: artRadius }}>
                  <Pic pic={musicInfo.pic} />
                  <View pointerEvents="none" style={[styles.highlight, { borderRadius: artRadius }, (touching || pressed) && styles.gloss]} />
                </View>
                <View style={styles.center}>
                  <Title name={musicInfo.name} singer={!isPlay && status ? status : musicInfo.singer} />
                </View>
              </Animated.View>
            )}
          </Pressable>
          <Animated.View pointerEvents="none" accessibilityLabel={t('player_bar_next')} style={[styles.hint, { left: '100%', opacity: hints.next }]}>
            <AppIcon name="next" filled size={15} color={accent} />
          </Animated.View>
        </Animated.View>
      </View>
      {isHorizontalMode && (
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_prev')} scaleTo={0.86} contentStyle={styles.button} onPress={() => { skip(-1) }}>
          <AppIcon name="prev" filled size={24} />
        </SpringPressable>
      )}
      <PlayButton compact />
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_next')} scaleTo={0.86} contentStyle={styles.button} onPress={() => { skip(1) }}>
        <AppIcon name="next" filled size={24} />
      </SpringPressable>
      <BarProgress isHome={isHome} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginBottom: 9,
    paddingTop: 8,
    paddingBottom: 10,
    paddingLeft: 12,
    paddingRight: 8,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
    backgroundColor: '#ffffff01',
    flexDirection: 'row',
    alignItems: 'center',
  },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: StyleSheet.hairlineWidth },
  progress: { position: 'absolute', bottom: 0, height: 8, overflow: 'hidden' },
  track: { position: 'absolute', bottom: 0, left: 0, right: 0, height: 2, borderRadius: 1 },
  button: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  pressable: { flex: 1 },
  highlight: { ...StyleSheet.absoluteFillObject, borderWidth: 0.75, borderColor: 'rgba(255,255,255,0.42)' },
  gloss: { backgroundColor: 'rgba(255,255,255,0.18)', borderColor: 'rgba(255,255,255,0.7)' },
  infoWrap: {
    flex: 1,
    alignSelf: 'stretch',
    overflow: 'hidden',
  },
  hint: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: HINT_WIDTH,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  center: {
    flex: 1,
    marginHorizontal: 10,
  },
})
