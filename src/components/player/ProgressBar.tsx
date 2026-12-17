import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, View, PanResponder } from 'react-native'
import Glass from '@/components/common/Glass'
import Text from '@/components/common/Text'
import { MOTION_SPRING } from '@/theme/motion'
import { formatPlayTime2 } from '@/utils/common'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useDrag } from '@/utils/hooks'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { haptic } from '@/utils/haptics'

const PreassBar = memo(({ onDragState, setDragProgress, onSetProgress }: {
  onDragState: (drag: boolean) => void
  setDragProgress: (progress: number) => void
  onSetProgress: (progress: number) => void
}) => {
  const {
    onLayout,
    onDragStart,
    onDragEnd,
    onDrag,
  } = useDrag(onSetProgress, onDragState, setDragProgress)

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponderCapture: () => true,
      onMoveShouldSetPanResponderCapture: () => true,
      onPanResponderMove: (_, gestureState) => {
        onDrag(gestureState.dx)
      },
      onPanResponderGrant: (evt, gestureState) => {
        haptic.tick()
        onDragStart(gestureState.dx, evt.nativeEvent.locationX)
      },
      onPanResponderRelease: () => {
        haptic.tick()
        onDragEnd()
      },
      onPanResponderTerminate: () => {
        onDragEnd()
      },
    }),
  ).current

  return <View onLayout={onLayout} style={styles.pressBar} {...panResponder.panHandlers} />
})

const Progress = ({ progress, duration, buffered }: {
  progress: number
  duration: number
  buffered: number
}) => {
  const theme = useTheme()
  const reduced = useReducedMotion()
  const [draging, setDraging] = useState(false)
  const [dragProgress, setDragProgress] = useState(0)
  const [trackWidth, setTrackWidth] = useState(0)
  const [previewWidth, setPreviewWidth] = useState(0)
  const expand = useRef(new Animated.Value(0)).current

  useEffect(() => {
    const toValue = draging ? 1 : 0
    if (reduced) {
      expand.setValue(toValue)
      return
    }
    const spring = Animated.spring(expand, { ...MOTION_SPRING.snappy, toValue })
    spring.start()
    return () => { spring.stop() }
  }, [draging, expand, reduced])

  const durationRef = useRef(duration)
  useEffect(() => {
    durationRef.current = duration
  }, [duration])
  const onSetProgress = useCallback((p: number) => {
    global.app_event.setProgress(p * durationRef.current)
  }, [])

  const activeFraction = draging ? dragProgress : progress
  const activePct: `${number}%` = `${Math.max(0, Math.min(100, activeFraction * 100))}%`
  const bufferedPct: `${number}%` = `${Math.max(0, Math.min(100, buffered * 100))}%`
  const previewLeft = Math.max(0, Math.min(trackWidth - previewWidth, dragProgress * trackWidth - previewWidth / 2))
  const { trackScaleY, thumbScale, previewStyle } = useMemo(() => ({
    trackScaleY: expand.interpolate({ inputRange: [0, 1], outputRange: [1, 1.75] }),
    thumbScale: expand.interpolate({ inputRange: [0, 1], outputRange: [0.48, 1] }),
    previewStyle: {
      opacity: expand,
      transform: [
        { translateY: expand.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
        { scale: expand.interpolate({ inputRange: [0, 1], outputRange: [0.72, 1] }) },
      ],
    },
  }), [expand])

  return (
    <View style={styles.progress} onLayout={({ nativeEvent }) => { setTrackWidth(nativeEvent.layout.width) }}>
      <Animated.View style={[styles.trackWrap, { transform: [{ scaleY: trackScaleY }] }]}>
        <View style={[styles.track, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(26,26,34,0.08)' }]}>
          <View style={[styles.fill, { width: bufferedPct, backgroundColor: theme.isDark ? 'rgba(255,255,255,0.26)' : 'rgba(26,26,34,0.18)' }]} />
          <View style={[styles.fill, { width: activePct, backgroundColor: draging ? theme['c-primary'] : theme['c-900'] }]} />
        </View>
      </Animated.View>
      <View pointerEvents="none" style={[styles.thumbRow, { width: activePct }]}>
        <Animated.View style={[styles.glow, { backgroundColor: theme['c-primary-alpha-800'], transform: [{ scale: thumbScale }] }]}>
          <View style={[styles.thumb, {
            backgroundColor: theme.isDark ? '#ffffff' : theme['c-900'],
            shadowColor: theme['c-primary'],
          }]} />
        </Animated.View>
      </View>
      <Animated.View pointerEvents="none" importantForAccessibility="no-hide-descendants"
        onLayout={({ nativeEvent }) => { setPreviewWidth(nativeEvent.layout.width) }}
        style={[styles.preview, { left: previewLeft }, previewStyle]}>
        <Glass radius={18} variant="chip" live={draging} />
        <Text size={14} numberOfLines={1} style={styles.time}>{formatPlayTime2(duration * dragProgress)}</Text>
      </Animated.View>
      <PreassBar onDragState={setDraging} setDragProgress={setDragProgress} onSetProgress={onSetProgress} />
    </View>
  )
}

const progressContentPadding = 12
const progressHeight = 4.6
const progressContentHeight = progressContentPadding * 2 + progressHeight

const styles = createStyle({
  progress: {
    width: '100%',
    height: progressContentHeight,
    justifyContent: 'center',
    zIndex: 1,
  },
  trackWrap: {
    width: '100%',
    height: progressHeight,
    justifyContent: 'center',
  },
  track: {
    width: '100%',
    height: progressHeight,
    borderRadius: 6,
    overflow: 'hidden',
  },
  fill: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    borderRadius: 6,
  },
  thumbRow: {
    position: 'absolute',
    left: 0,
    height: progressContentHeight,
    justifyContent: 'center',
    alignItems: 'flex-end',
  },
  thumb: {
    width: 14,
    height: 14,
    borderRadius: 7,
    elevation: 4,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.35,
    shadowRadius: 4,
  },
  glow: {
    width: 24,
    height: 24,
    marginRight: -12,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  preview: {
    position: 'absolute',
    bottom: '100%',
    marginBottom: 14,
    maxWidth: '100%',
    paddingHorizontal: 14,
    paddingVertical: 7,
    alignItems: 'center',
  },
  time: {
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
  },
  pressBar: {
    position: 'absolute',
    left: 0,
    top: 0,
    height: progressContentHeight,
    width: '100%',
    zIndex: 6,
  },
})

export default Progress
