import { memo, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, PanResponder, SafeAreaView, StyleSheet, useAnimatedValue, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { dockWidth, useDockInset } from '@/components/BottomDock'
import { subscribeUndoSnackbar, type UndoSnackbarPayload } from '@/core/undo'
import { useI18n } from '@/lang'
import { HOME_SCREEN } from '@/navigation/screenNames'
import { Provider } from '@/store/Provider'
import { createSpringConfig } from '@/theme/motion'
import { TYPOGRAPHY } from '@/theme/typography'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import Glass, { getContrastTextColor, useGlassColors } from './Glass'
import SpringPressable from './SpringPressable'
import Text from './Text'

const hidden = 60
const overlayName = 'lxm.UndoSnackbar'
let opening: UndoSnackbarPayload | undefined

// A pushed native screen covers Home even while its React tree is mounted.
const Snackbar = ({ overlayId }: { overlayId?: string }) => {
  const t = useI18n()
  const inset = useDockInset()
  const reduced = useReducedMotion()
  const { theme, accent, divider } = useGlassColors()
  const [notice, setNotice] = useState<UndoSnackbarPayload>()
  const active = useRef<UndoSnackbarPayload>()
  const offset = useAnimatedValue(hidden)
  const remaining = useAnimatedValue(1)

  const slide = useCallback((toValue: number) => Animated.spring(offset, {
    ...createSpringConfig('snappy', reduced), toValue,
  }), [offset, reduced])

  useEffect(() => {
    let home = true
    const screen = Navigation.events().registerComponentDidAppearListener(({ componentName }) => {
      if (componentName != overlayName) home = componentName == HOME_SCREEN
    })
    const show = (payload: UndoSnackbarPayload) => {
      if (active.current) offset.setValue(12)
      active.current = payload
      setNotice(payload)
    }
    const unsubscribe = subscribeUndoSnackbar(payload => {
      if (overlayId != null || (home && !opening)) {
        show(payload)
        return
      }
      if (opening) {
        opening = payload
        return
      }
      opening = payload
      void Navigation.showOverlay({
        component: {
          name: overlayName,
          options: { layout: { componentBackgroundColor: 'transparent' }, overlay: { interceptTouchOutside: false } },
        },
      }).catch(error => {
        if (opening) show(opening)
        opening = undefined
        console.warn('Could not present undo overlay', error)
      })
    })
    if (overlayId && opening) {
      show(opening)
      opening = undefined
    }
    return () => {
      unsubscribe()
      screen.remove()
    }
  }, [offset, overlayId])

  const dismiss = useCallback((undo = false) => {
    if (!notice || active.current !== notice) return
    active.current = undefined
    remaining.stopAnimation()
    slide(hidden).start(({ finished }) => {
      if (!finished || active.current) return
      setNotice(undefined)
      if (overlayId) void Navigation.dismissOverlay(overlayId)
    })
    if (undo) {
      haptic.confirm()
      void notice.onUndo()
    }
  }, [notice, remaining, slide, overlayId])

  useLayoutEffect(() => {
    if (!notice || active.current !== notice) return
    slide(0).start()
    remaining.setValue(1)
    const countdown = Animated.timing(remaining, {
      toValue: 0, duration: notice.duration ?? 5000, easing: Easing.linear, useNativeDriver: true, isInteraction: false,
    })
    countdown.start(({ finished }) => { if (finished) dismiss() })
    return () => { countdown.stop() }
  }, [notice, remaining, slide, dismiss])

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, { dx, dy }) => dy > 6 && dy > Math.abs(dx),
    onPanResponderMove: (_, { dy }) => {
      if (active.current === notice) offset.setValue(Math.max(0, dy))
    },
    onPanResponderRelease: (_, { dy, vy }) => {
      if (active.current !== notice) return
      if (dy > 24 || vy > 0.45) dismiss()
      else slide(0).start()
    },
    onPanResponderTerminate: () => {
      if (active.current === notice) slide(0).start()
    },
  }), [notice, offset, dismiss, slide])

  if (!notice) return null
  const label = notice.undoLabel ?? t('undo_action')
  const buttonColor = theme['c-font']
  const opacity = offset.interpolate({ inputRange: [0, hidden], outputRange: [1, 0], extrapolate: 'clamp' })
  return (
    <SafeAreaView pointerEvents="box-none" style={[styles.frame, { bottom: inset + 10 }]}>
      <Animated.View {...pan.panHandlers} onAccessibilityEscape={() => { dismiss() }}
        style={[styles.pill, { opacity, transform: [{ translateY: reduced ? 0 : offset }] }]}>
        <Glass radius={30} variant="bar" live />
        <View style={styles.content}>
          <Text accessibilityLiveRegion="polite" numberOfLines={2} style={TYPOGRAPHY.body}>{notice.message}</Text>
          <View style={[styles.track, { backgroundColor: divider }]}>
            <Animated.View style={[styles.fill, { backgroundColor: accent, transform: [{ scaleX: remaining }] }]} />
          </View>
        </View>
        <SpringPressable accessibilityRole="button" accessibilityLabel={label} onPress={() => { dismiss(true) }}
          style={styles.action} contentStyle={[styles.button, { backgroundColor: buttonColor }]}>
          <Text color={getContrastTextColor(buttonColor, theme.isDark)} numberOfLines={1} style={styles.label}>{label}</Text>
        </SpringPressable>
      </Animated.View>
    </SafeAreaView>
  )
}

Navigation.registerComponent(overlayName, () => ({ componentId }: { componentId: string }) => (
  <Provider><Snackbar overlayId={componentId} /></Provider>
))

export default memo(() => <Snackbar />)

const styles = StyleSheet.create({
  frame: { position: 'absolute', left: 0, right: 0, zIndex: 10 },
  pill: {
    ...dockWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
    padding: 8,
    paddingLeft: 22,
    borderRadius: 30,
    backgroundColor: '#ffffff01',
    elevation: 8,
    shadowColor: '#151723',
    shadowOpacity: 0.18,
    shadowOffset: { width: 0, height: 5 },
    shadowRadius: 14,
  },
  content: { flex: 1, gap: 5 },
  track: { height: 2, borderRadius: 1, overflow: 'hidden' },
  // Centre the fill on the left edge so native scaleX drains towards the start.
  fill: { width: '200%', left: '-100%', height: 2 },
  action: { maxWidth: '45%' },
  button: { minHeight: 44, justifyContent: 'center', borderRadius: 22, paddingHorizontal: 16 },
  label: { ...TYPOGRAPHY.body, fontWeight: '700' },
})
