import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, PanResponder, Platform, requireNativeComponent, StyleSheet, useAnimatedValue, View, type GestureResponderHandlers, type ViewProps } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useHorizontalMode, useWindowSize } from '@/utils/hooks'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { haptic } from '@/utils/haptics'

export const VerticalDrag = Platform.OS == 'android' ? requireNativeComponent<ViewProps>('LXVerticalDrag') : View
const DragContext = createContext<GestureResponderHandlers>({})
export const usePlayerDrag = () => useContext(DragContext)

interface CoverOrigin { x: number, y: number, size: number }
let nextCover: CoverOrigin | undefined
export const setPlayerCoverOrigin = (origin: CoverOrigin) => { nextCover = origin }
const CoverEntry = createContext<{ origin: CoverOrigin, progress: Animated.Value, ready: () => void } | null>(null)

export const PlayerCover = ({ frame, children }: { frame: { width: number, height: number }, children: React.ReactNode }) => {
  const entry = useContext(CoverEntry)
  const target = useRef<View>(null)
  const [center, setCenter] = useState<{ x: number, y: number }>()
  useEffect(() => {
    if (center) entry?.ready()
  }, [center, entry])
  if (!entry) return <>{children}</>

  const { progress, origin } = entry
  const size = Math.max(1, Math.min(frame.width - 44, frame.height - 18, 440))
  const transform = center && [
    { translateX: Animated.multiply(progress, origin.x - center.x) },
    { translateY: Animated.multiply(progress, origin.y - center.y) },
    { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [1, origin.size / size] }) },
  ]
  return (
    <Animated.View ref={target} pointerEvents="none" collapsable={false}
      style={[styles.artwork, { width: frame.width, height: frame.height, transform }]}
      onLayout={() => {
        if (center) return
        target.current!.measureInWindow((x, y, width, height) => { setCenter({ x: x + width / 2, y: y + height / 2 }) })
      }}>
      {children}
    </Animated.View>
  )
}

export default function PlayerSheet({ componentId, children }: { componentId: string, children: React.ReactNode }) {
  const { width, height } = useWindowSize()
  const reduced = useReducedMotion()
  const horizontal = useHorizontalMode()
  const position = useAnimatedValue(0, { useNativeDriver: true })
  const entering = useAnimatedValue(reduced ? 0 : 1, { useNativeDriver: true })
  const [laidOut, setLaidOut] = useState(reduced)
  const [origin] = useState(nextCover)
  const entryInset = 0.055
  const entryLift = Math.min(height * 0.09, 72)
  const cover = useMemo(() => {
    if (!origin || horizontal || reduced) return null
    // Undo the sheet's initial transform so the first frame meets the lifted mini cover.
    const scale = 1 - entryInset
    return {
      origin: { x: (origin.x - width * entryInset / 2) / scale, y: (origin.y - entryLift) / scale, size: origin.size / scale },
      progress: entering,
      ready: () => { setLaidOut(true) },
    }
  }, [entering, entryLift, horizontal, origin, reduced, width])
  useEffect(() => { nextCover = undefined }, [])

  useEffect(() => {
    if (reduced) {
      entering.setValue(0)
      return
    }
    if (!laidOut) return
    const spring = Animated.spring(entering, {
      toValue: 0, stiffness: 340, damping: 32, mass: 0.85, overshootClamping: true, useNativeDriver: true,
    })
    spring.start()
    return () => { spring.stop() }
  }, [entering, laidOut, reduced])

  const drag = useMemo(() => {
    let startY = 0
    let ignore = false
    let closing = false
    let ticked = false
    const restore = () => {
      if (reduced) {
        position.setValue(0)
        return
      }
      Animated.spring(position, {
        toValue: 0, stiffness: 320, damping: 32, overshootClamping: true, useNativeDriver: true,
      }).start()
    }
    const dismiss = () => {
      void Navigation.dismissModal(componentId, { animations: { dismissModal: { exit: { enabled: false } } } })
    }
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: (event) => {
        startY = event.nativeEvent.pageY
        ignore = closing
        ticked = false
        return false
      },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) => {
        if (ignore || Math.max(Math.abs(dx), Math.abs(dy)) < 7) return false
        // Commit to one axis so a horizontal swipe to lyrics never starts a dismissal.
        ignore = numberActiveTouches != 1 || dy < Math.abs(dx) * 1.25
        return !ignore
      },
      onPanResponderMove: (event) => {
        const dy = Math.max(0, event.nativeEvent.pageY - startY)
        position.setValue(dy)
        if (!ticked && dy >= height * 0.24) {
          ticked = true
          haptic.tick()
        }
      },
      onPanResponderTerminate: restore,
      onPanResponderRelease: (event, { vy }) => {
        const dy = event.nativeEvent.pageY - startY
        const pulledFar = dy >= height * 0.24
        const flickedDown = dy > 32 && vy > 0.8
        if (vy < -0.6 || (!pulledFar && !flickedDown)) {
          restore()
          return
        }
        closing = true
        haptic.impact()
        if (reduced) {
          dismiss()
          return
        }
        Animated.timing(position, {
          toValue: height,
          duration: Math.max(110, Math.round(270 * (1 - dy / height))),
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }).start(({ finished }) => { if (finished) dismiss() })
      },
    }).panHandlers
  }, [componentId, height, position, reduced])

  const reveal = position.interpolate({ inputRange: [0, height * 0.26], outputRange: [0, 1], extrapolate: 'clamp' })
  const inset = Animated.add(Animated.multiply(reveal, reduced ? 0 : 10 / width), Animated.multiply(entering, entryInset))
  const offset = Animated.add(position, Animated.multiply(entering, entryLift))
  const sheetStyle = {
    opacity: cover ? entering.interpolate({ inputRange: [0, 0.65, 1], outputRange: [1, 1, 0] }) : 1,
    borderRadius: Animated.multiply(Animated.add(reveal, entering), 26),
    transform: [
      { translateY: Animated.subtract(offset, Animated.multiply(inset, height / 2)) },
      { scale: Animated.subtract(1, inset) },
    ],
  }
  const opacity = position.interpolate({ inputRange: [0, height], outputRange: [0.18, 0], extrapolate: 'clamp' })

  return (
    <View style={styles.container} onLayout={() => { if (!cover) setLaidOut(true) }}>
      <Animated.View pointerEvents="none" style={[styles.shade, { opacity }]} />
      {/* Let navigation measure the shared artwork at its final coordinates before transforming the sheet. */}
      <Animated.View style={[styles.sheet, laidOut || reduced ? sheetStyle : { opacity: 0 }]}>
        <CoverEntry.Provider value={cover}>
          <DragContext.Provider value={drag}>{children}</DragContext.Provider>
        </CoverEntry.Provider>
      </Animated.View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  artwork: { position: 'absolute', top: 0, left: 0 },
  shade: { ...StyleSheet.absoluteFillObject, backgroundColor: '#060610' },
  sheet: { flex: 1, overflow: 'hidden' },
})
