import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, PanResponder, Platform, Pressable, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { haptic } from '@/utils/haptics'
import AppIcon, { isAppIconName, type AppIconName } from './AppIcon'
import Glass, { useGlassColors } from './Glass'
import { AnimatedText } from './Text'

interface Props<T> {
  items: ReadonlyArray<{ id: T, icon?: string, appIcon?: AppIconName, label: string }>
  value: T
  onChange: (value: T) => void
  dock?: boolean
  collapse?: Animated.Value
  compact?: boolean
}

const tabIcon = (icon: string | undefined, dock: boolean) => {
  if (dock && icon == 'equalizer') return 'chart'
  if (dock && icon == 'library-music') return 'library'
  return icon
}

// React Native adaptation of Kyant0/AndroidLiquidGlass's LiquidBottomTabs:
// a crystalline live-refracting glass dock with a spring-elastic floating lens
// that stretches subtly while dragged and snaps cleanly between tabs.
export default function GlassTabs<T extends string>({ items, value, onChange, collapse, dock = false, compact = false }: Props<T>) {
  const { theme, accent } = useGlassColors()
  const reduced = useReducedMotion()
  const selectedIndex = items.findIndex(item => item.id == value)
  const index = Math.max(0, selectedIndex)
  const [step, setStep] = useState(0)
  const [pressing, setPressing] = useState(false)
  const position = useRef(new Animated.Value(index)).current
  const scaleX = useRef(new Animated.Value(1)).current
  const scaleY = useRef(new Animated.Value(1)).current
  const bounce = useRef(new Animated.Value(0)).current
  const previousIndex = useRef(index)

  const start = useRef(index)
  const lastDragTab = useRef(index)
  const stepRef = useRef(step)
  stepRef.current = step
  const indexRef = useRef(index)
  indexRef.current = index
  const itemsRef = useRef(items)
  itemsRef.current = items
  const onChangeRef = useRef(onChange)
  onChangeRef.current = onChange

  const move = useCallback((toValue: number) => {
    if (reduced) {
      position.setValue(toValue)
      return
    }
    Animated.spring(position, {
      toValue,
      stiffness: 300,
      damping: 29,
      mass: 0.72,
      useNativeDriver: true,
    }).start()
  }, [position, reduced])

  useEffect(() => {
    move(index)
    const changed = previousIndex.current != index
    previousIndex.current = index
    bounce.setValue(0)
    if (reduced) {
      scaleX.setValue(1)
      scaleY.setValue(1)
      return
    }
    if (!changed) return
    const animation = Animated.sequence([
      Animated.timing(bounce, { toValue: 1, duration: 90, useNativeDriver: true }),
      Animated.spring(bounce, { toValue: 0, stiffness: 420, damping: 24, mass: 0.6, useNativeDriver: true }),
    ])
    animation.start()
    return () => { animation.stop() }
  }, [index, move, reduced, bounce, scaleX, scaleY])

  const press = useCallback((down: boolean, dragging = false) => {
    setPressing(down)
    if (reduced) return
    Animated.parallel([
      Animated.spring(scaleX, {
        toValue: down ? (dragging ? 1.11 : 1.06) : 1,
        stiffness: 520,
        damping: 24,
        mass: 0.52,
        useNativeDriver: true,
      }),
      Animated.spring(scaleY, {
        toValue: down ? (dragging ? 0.94 : 1.03) : 1,
        stiffness: 520,
        damping: 24,
        mass: 0.52,
        useNativeDriver: true,
      }),
    ]).start()
  }, [reduced, scaleX, scaleY])

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponderCapture: (_, gesture) => stepRef.current > 0 && Math.abs(gesture.dx) > Math.max(7, Math.abs(gesture.dy)),
    onPanResponderGrant: () => {
      lastDragTab.current = start.current
      haptic.tick()
      press(true, true)
    },
    onPanResponderMove: (_, gesture) => {
      const s = stepRef.current
      if (s <= 0) return
      const raw = start.current + gesture.dx / s
      const max = itemsRef.current.length - 1
      const snapped = Math.min(max, Math.max(0, Math.round(raw)))
      if (snapped != lastDragTab.current) {
        lastDragTab.current = snapped
        haptic.tick()
      }
      // Soft rubber-band resistance past edges
      const clamped = raw < 0 ? raw * 0.22 : raw > max ? max + (raw - max) * 0.22 : raw
      position.setValue(clamped)
      if (!reduced) {
        const stretch = Math.min(0.06, Math.abs(gesture.vx) * 6 / s)
        scaleX.setValue(1.04 + stretch)
        scaleY.setValue(1 - stretch * 0.5)
      }
    },
    onPanResponderRelease: (_, gesture) => {
      const s = stepRef.current
      const raw = s > 0 ? start.current + gesture.dx / s : indexRef.current
      const next = Math.min(itemsRef.current.length - 1, Math.max(0, Math.round(raw)))
      press(false)
      move(next)
      if (next != indexRef.current) onChangeRef.current(itemsRef.current[next].id)
    },
    onPanResponderTerminate: () => {
      press(false)
      move(indexRef.current)
    },
  }), [move, position, press, reduced, scaleX, scaleY])

  const fold = useMemo(() => {
    if (!collapse) return
    const tween = (from: number, to: number, start: number, end: number) => collapse.interpolate({
      inputRange: [start, end], outputRange: [from, to], extrapolate: 'clamp',
    })
    return {
      shadow: { elevation: tween(4, 0, 0, 0.08) },
      surface: {
        transform: [{ translateX: tween(0, 48 - (step * items.length + 8), 0.10, 0.55) }, { scaleY: tween(1, 0.84, 0, 0.52) }],
      },
      lens: { opacity: tween(1, 0, 0, 0.3) },
      label: { opacity: tween(1, 0, 0, 0.17) },
      items: items.map((_, index) => {
        // Fade the trailing icon first. Each icon travels less than one slot.
        const end = 0.46 - index * 0.08
        const shift = index ? -step * 0.55 : 20 - step * 0.5
        return {
          opacity: tween(1, 0, end - 0.24, end),
          transform: [
            { translateX: tween(0, shift, index * 0.025, end) },
            { translateY: tween(0, 6, 0, 0.2) },
            { scale: tween(1, 0.55, 0, end) },
          ],
        }
      }),
    }
  }, [collapse, step, items])
  const lensScaleX = Animated.multiply(scaleX, bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.07] }))
  const iconScale = bounce.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] })
  const radius = dock ? 29 : compact ? 21 : 18
  const lensBg = dock
    ? (theme.isDark ? 'rgba(255, 255, 255, 0.13)' : 'rgba(108, 108, 114, 0.115)')
    : (theme.isDark ? 'rgba(255, 255, 255, 0.16)' : '#ffffff')
  const lensBorder = dock
    ? 'transparent'
    : (theme.isDark ? 'rgba(255, 255, 255, 0.18)' : 'rgba(255, 255, 255, 0.95)')

  return (
    <Animated.View
      accessibilityRole="tablist"
      style={[
        styles.container,
        {
          borderRadius: radius,
          borderColor: theme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.72)',
        },
        dock && styles.dock,
        fold?.shadow,
        compact && styles.compact,
      ]}
    >
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, dock && styles.mask]}>
        <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: radius }, fold?.surface]}>
          <Glass radius={radius} variant={dock ? 'dock' : 'chip'} pressed={pressing} live />
        </Animated.View>
      </View>
      <View
        style={styles.row}
        {...pan.panHandlers}
        onLayout={e => { setStep(e.nativeEvent.layout.width / items.length) }}
      >
        {step > 0 && selectedIndex >= 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.lens,
              {
                width: step,
                borderRadius: radius - 4,
                backgroundColor: lensBg,
                borderColor: lensBorder,
                transform: [
                  { translateX: Animated.multiply(position, step) },
                  { scaleX: lensScaleX },
                  { scaleY },
                ],
              },
              !dock && styles.raised,
              fold?.lens,
            ]}
          />
        )}
        {items.map((item, tabIndex) => {
          const selected = item.id == value
          const color = dock
            ? (selected ? accent : theme['c-font'])
            : (selected ? theme['c-font'] : theme['c-750'])
          const icon = item.appIcon ?? tabIcon(item.icon, dock)
          return (
            <Pressable
              key={item.id}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              style={[styles.tab, dock && styles.large, compact && styles.small]}
              onPressIn={() => { start.current = tabIndex; press(true) }}
              onPressOut={() => { press(false) }}
              onPress={() => {
                if (item.id != value) haptic.tick()
                onChange(item.id)
              }}
            >
              <Animated.View style={[styles.tabContent, fold?.items[tabIndex]]}>
                {icon && (
                  <Animated.View style={{ transform: [{ scale: selected ? iconScale : 1 }] }}>
                    {isAppIconName(icon)
                      ? <AppIcon name={icon} filled={selected} size={dock ? 26 : 23} color={color} />
                      : <MaterialIcons name={icon} size={dock ? 26 : 23} color={color} />}
                  </Animated.View>
                )}
                <AnimatedText
                  numberOfLines={1}
                  size={dock ? (Platform.OS == 'ios' ? 12 : 11) : compact ? 13 : 14}
                  adjustsFontSizeToFit={dock && Platform.OS == 'ios'}
                  color={color}
                  style={[styles.label, selected && styles.selectedLabel, fold?.label]}
                  maxFontSizeMultiplier={dock ? 1.2 : undefined}
                >
                  {item.label}
                </AnimatedText>
              </Animated.View>
            </Pressable>
          )
        })}
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  container: {
    marginHorizontal: 20,
    padding: 4,
    borderWidth: StyleSheet.hairlineWidth,
  },
  dock: {
    flex: 1,
    marginHorizontal: 0,
    borderWidth: 0,
    elevation: 4,
    shadowColor: '#54545c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    backgroundColor: '#ffffff01',
  },
  compact: {
    marginHorizontal: 0,
    minWidth: 122,
    padding: 3,
    backgroundColor: '#77778c18',
    elevation: 2,
    shadowColor: '#433346',
  },
  small: { minHeight: 31 },
  row: { flexDirection: 'row' },
  lens: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    left: 0,
    borderWidth: StyleSheet.hairlineWidth * 1.4,
    overflow: 'hidden',
  },
  raised: { elevation: 2, shadowColor: '#383238' },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 38 },
  large: { minHeight: 50 },
  tabContent: { alignItems: 'center', gap: 1 },
  mask: { overflow: 'hidden', borderRadius: 29 },
  label: { fontWeight: '600', letterSpacing: -0.1, includeFontPadding: false },
  selectedLabel: { fontWeight: '700' },
})
