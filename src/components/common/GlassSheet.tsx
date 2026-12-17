import { forwardRef, useCallback, useEffect, useImperativeHandle, useMemo, useRef, type ReactNode } from 'react'
import { Animated, Image, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native'
import { genresImage } from '@/resources/images'
import { useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useSafeAreaInsets } from '@/utils/windowSizeTools'
import AppIcon from './AppIcon'
import Glass, { Backdrop, useGlassColors } from './Glass'
import SpringPressable from './SpringPressable'
import Text from './Text'

interface Props {
  title: ReactNode
  action?: ReactNode
  onClose: () => void
  onShow?: () => void
  children: ReactNode
}

export interface GlassSheetType {
  dismiss: () => void
}

const CLOSE_THRESHOLD = 84

export default forwardRef<GlassSheetType, Props>(({ title, action, onClose, onShow, children }, ref) => {
  const { width, height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const t = useI18n()
  const { theme, specularTop } = useGlassColors()
  const reduced = useReducedMotion()
  const closingRef = useRef(false)
  const crossedThreshold = useRef(false)
  const progress = useRef(new Animated.Value(reduced ? 1 : 0)).current
  const dragY = useRef(new Animated.Value(0)).current

  useEffect(() => {
    if (closingRef.current) return
    if (reduced) {
      progress.setValue(1)
      return
    }
    const animation = Animated.spring(progress, {
      toValue: 1,
      stiffness: 340,
      damping: 30,
      mass: 0.82,
      useNativeDriver: true,
    })
    animation.start()
    return () => { animation.stop() }
  }, [progress, reduced])

  const dismiss = useCallback(() => {
    if (closingRef.current) return
    closingRef.current = true
    if (reduced) {
      onClose()
      return
    }
    Animated.timing(progress, {
      toValue: 0,
      duration: 210,
      useNativeDriver: true,
    }).start(({ finished }) => { if (finished) onClose() })
  }, [onClose, progress, reduced])

  useImperativeHandle(ref, () => ({ dismiss }), [dismiss])

  const resetDrag = useCallback(() => {
    crossedThreshold.current = false
    if (reduced) {
      dragY.setValue(0)
      return
    }
    Animated.spring(dragY, { toValue: 0, stiffness: 420, damping: 30, useNativeDriver: true }).start()
  }, [dragY, reduced])

  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 8 && Math.abs(g.dy) > Math.abs(g.dx) * 1.2,
    onPanResponderMove: (_, g) => {
      const pastThreshold = g.dy > CLOSE_THRESHOLD
      if (pastThreshold && !crossedThreshold.current) haptic.tick()
      crossedThreshold.current = pastThreshold
      dragY.setValue(g.dy > 0 ? g.dy : g.dy * 0.18)
    },
    onPanResponderRelease: (_, g) => {
      if (g.dy > CLOSE_THRESHOLD || g.vy > 0.75) dismiss()
      else resetDrag()
    },
    onPanResponderTerminate: resetDrag,
  }), [dismiss, dragY, resetDrag])

  const travel = Math.min(400, height * 0.58)
  const scrimOpacity = Animated.multiply(progress, dragY.interpolate({
    inputRange: [0, travel], outputRange: [1, 0], extrapolate: 'clamp',
  }))
  const sheetTranslateY = Animated.add(
    progress.interpolate({ inputRange: [0, 1], outputRange: [travel, 0] }),
    dragY,
  )
  const sheetScale = progress.interpolate({ inputRange: [0, 1], outputRange: [0.985, 1] })

  return (
    <Modal transparent animationType="none" onRequestClose={dismiss} onShow={onShow}
      {...(Platform.OS == 'ios'
        ? { supportedOrientations: ['portrait', 'landscape'] as const }
        : { hardwareAccelerated: true, statusBarTranslucent: true })}>
      <KeyboardAvoidingView behavior="padding" style={styles.frame}>
        <Animated.View style={[styles.scrimWrap, { opacity: scrimOpacity }]}>
          <Pressable accessible={false} style={styles.scrim} onPress={dismiss} />
        </Animated.View>
        <Animated.View
          accessibilityViewIsModal
          onAccessibilityEscape={dismiss}
          style={[
            styles.sheet,
            width > height && styles.landscape,
            {
              marginBottom: 12 + insets.bottom,
              backgroundColor: theme.isDark ? '#202023ee' : '#ffffffee',
              borderColor: theme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.85)',
              opacity: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 1, 1] }),
              transform: [{ translateY: sheetTranslateY }, { scale: sheetScale }],
            },
          ]}
        >
          <Backdrop style={StyleSheet.absoluteFill} pointerEvents="none">
            <Image source={genresImage} resizeMode="cover" style={[styles.glow, { opacity: theme.isDark ? 0.09 : 0.035 }]} />
          </Backdrop>
          <Glass radius={26} variant="sheet" live />
          <View pointerEvents="none" style={[styles.highlight, { backgroundColor: specularTop }]} />
          <View collapsable={false} {...pan.panHandlers}>
            <View style={styles.grabberRow}>
              <View style={[styles.grabber, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.28)' : 'rgba(60,60,72,0.22)' }]} />
            </View>
            <View style={styles.heading}>
              {typeof title == 'string'
                ? <Text accessibilityRole="header" numberOfLines={2} size={20} style={styles.title}>{title}</Text>
                : title}
              {action}
              <SpringPressable
                accessibilityRole="button"
                accessibilityLabel={t('close')}
                hitSlop={7}
                scaleTo={0.9}
                contentStyle={[styles.close, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.12)' : 'rgba(118,118,128,0.09)' }]}
                onPress={dismiss}
              >
                <AppIcon name="close" color={theme['c-750']} size={19} />
              </SpringPressable>
            </View>
          </View>
          {children}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  )
})

const styles = StyleSheet.create({
  frame: { flex: 1, alignItems: 'center', justifyContent: 'flex-end', paddingHorizontal: 12 },
  scrimWrap: { ...StyleSheet.absoluteFillObject },
  scrim: { flex: 1, backgroundColor: 'rgba(12, 12, 18, 0.24)' },
  landscape: { maxHeight: '89%' },
  sheet: {
    overflow: 'hidden',
    width: '100%',
    maxWidth: 540,
    borderRadius: 26,
    maxHeight: '82%',
    borderWidth: StyleSheet.hairlineWidth * 1.6,
    elevation: 11,
    shadowColor: '#0e0f18',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
  },
  glow: { width: '100%', height: '100%' },
  highlight: { position: 'absolute', top: 0, left: 26, right: 26, height: StyleSheet.hairlineWidth },
  grabberRow: { alignItems: 'center', paddingTop: 10, paddingBottom: 7 },
  grabber: { width: 36, height: 4, borderRadius: 2 },
  heading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 20, paddingTop: 5, paddingBottom: 12, gap: 10 },
  title: { fontWeight: '700', letterSpacing: -0.35, flex: 1 },
  close: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
})
