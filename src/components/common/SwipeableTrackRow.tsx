import { createElement, memo, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated, PanResponder, Platform, requireNativeComponent, StyleSheet, View, type ViewProps } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import './HorizontalRail'
import Text from './Text'

interface Props {
  children: ReactNode
  onSwipeRight?: () => void
  rightLabel?: string
  rightIcon?: string
  onSwipeLeft?: () => void
  leftLabel?: string
  leftIcon?: string
  leftTone?: 'accent' | 'danger'
  enabled?: boolean
}

interface RowProps extends ViewProps {
  threshold?: number
  onSwipeLeft?: () => void
  onSwipeRight?: () => void
}

// iOS keeps the drag on the UI thread. Android uses the existing horizontal axis lock.
const iosHost = Platform.OS == 'ios' ? requireNativeComponent<RowProps>('LXSwipeRow') : null
const rowHost = iosHost ?? (Platform.OS == 'android' ? 'LXHorizontalRail' : View)
const threshold = 64

const ActiveRow = ({ children, onSwipeRight, onSwipeLeft, rightLabel, leftLabel, rightIcon, leftIcon, leftTone }: Props) => {
  const t = useI18n()
  const theme = useTheme()
  const reduced = useReducedMotion()
  const [offset] = useState(() => new Animated.Value(0))
  const handlers = useRef({ onSwipeRight, onSwipeLeft })
  handlers.current = { onSwipeRight, onSwipeLeft }

  const pan = useMemo(() => {
    if (iosHost) return
    let origin = 0
    let armed = 0
    const move = (x: number) => {
      const dx = x - origin
      const action = dx > 0 ? handlers.current.onSwipeRight : handlers.current.onSwipeLeft
      const distance = action ? Math.abs(dx) : 0
      const direction = distance >= threshold ? Math.sign(dx) : 0
      if (direction && direction != armed) haptic.tick()
      armed = direction
      const drag = distance <= threshold ? distance : threshold + 32 * (1 - Math.exp((threshold - distance) / 48))
      offset.setValue(Math.sign(dx) * drag)
    }
    const reset = () => {
      armed = 0
      if (reduced) offset.setValue(0)
      else Animated.spring(offset, { toValue: 0, stiffness: 380, damping: 32, mass: 0.75, useNativeDriver: true }).start()
    }
    return PanResponder.create({
      // PanResponder resets dx on grant. Keep the initial touch for the full 64 dp gesture.
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        origin = nativeEvent.pageX
        return false
      },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) =>
        numberActiveTouches == 1 && Math.abs(dx) > 12 && Math.abs(dx) > Math.abs(dy) * 1.5 &&
        !!(dx > 0 ? handlers.current.onSwipeRight : handlers.current.onSwipeLeft),
      onPanResponderGrant: ({ nativeEvent }) => { move(nativeEvent.pageX) },
      onPanResponderMove: ({ nativeEvent }) => { move(nativeEvent.pageX) },
      onPanResponderRelease: ({ nativeEvent }) => {
        move(nativeEvent.pageX)
        const action = armed > 0 ? handlers.current.onSwipeRight : armed < 0 ? handlers.current.onSwipeLeft : undefined
        reset()
        action?.()
      },
      onPanResponderTerminate: reset,
    })
  }, [offset, reduced])

  const danger = leftTone == 'danger'
  const next = rightLabel ?? t('swipe_play_next')
  const left = leftLabel ?? t(danger ? 'swipe_remove' : 'swipe_favorite')
  const accent = theme['c-primary-dark-600']
  const leftColor = danger ? (theme.isDark ? '#ff9a98' : '#b52b31') : accent
  const actions = []
  if (onSwipeRight) actions.push({ name: 'swipeRight', label: next })
  if (onSwipeLeft) actions.push({ name: 'swipeLeft', label: left })

  const gesture = pan ? pan.panHandlers : { threshold, onSwipeLeft, onSwipeRight }
  return createElement<RowProps>(rowHost, { style: styles.row, ...gesture },
    <Animated.View style={pan && { transform: [{ translateX: offset }] }}>
      {children}
      {onSwipeRight && (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.hint, { left: -threshold + 2, backgroundColor: theme['c-primary-alpha-900'] }]}>
          <MaterialIcons name={rightIcon ?? 'playlist-play'} size={21} color={accent} />
          <Text numberOfLines={2} adjustsFontSizeToFit size={11} color={accent} style={styles.label}>{next}</Text>
        </View>
      )}
      {onSwipeLeft && (
        <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
          style={[styles.hint, { right: -threshold + 2, backgroundColor: danger ? '#e43c411f' : theme['c-primary-alpha-900'] }]}>
          <MaterialIcons name={leftIcon ?? (danger ? 'remove-circle-outline' : 'favorite')} size={20} color={leftColor} />
          <Text numberOfLines={2} adjustsFontSizeToFit size={11} color={leftColor} style={styles.label}>{left}</Text>
        </View>
      )}
    </Animated.View>,
    <View accessible pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityLabel={t('now_actions')}
      accessibilityActions={actions} onAccessibilityAction={({ nativeEvent }) => {
        if (nativeEvent.actionName == 'swipeRight') onSwipeRight?.()
        if (nativeEvent.actionName == 'swipeLeft') onSwipeLeft?.()
      }} />,
  )
}

export default memo((props: Props) => props.enabled === false || (!props.onSwipeLeft && !props.onSwipeRight)
  ? <>{props.children}</>
  : <ActiveRow {...props} />)

const styles = StyleSheet.create({
  row: { overflow: 'hidden' },
  hint: { position: 'absolute', top: 4, bottom: 4, width: threshold - 4, borderRadius: 15, alignItems: 'center', justifyContent: 'center', gap: 2 },
  label: { textAlign: 'center', fontWeight: '600' },
})
