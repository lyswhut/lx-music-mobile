import { useCallback, useMemo, useRef, useState } from 'react'
import { Animated } from 'react-native'

// Distance in dp. Only a finger drag can move the player. Inertia, seeking
// and automatic lyric alignment all use the same scroll view.
const distance = 148

export const useLyricMotion = (page: Animated.AnimatedAddition<number>, reduced: boolean) => {
  const [hidden, setHidden] = useState(false)
  const start = useRef<{ y: number, from: number } | null>(null)
  const { scroll, anchor, dragging, offset, progress } = useMemo(() => {
    const scroll = new Animated.Value(0)
    const anchor = new Animated.Value(0)
    const dragging = new Animated.Value(0)
    const offset = new Animated.Value(0)
    const travel = Animated.add(offset, Animated.multiply(Animated.subtract(scroll, anchor), dragging))
    const fraction = travel.interpolate({ inputRange: [5, distance], outputRange: [0, 1], extrapolate: 'clamp' })
    // Sliding back to the cover brings the controls back with the artwork.
    const lyrics = page.interpolate({ inputRange: [0.46, 1], outputRange: [0, 1], extrapolate: 'clamp' })
    return { scroll, anchor, dragging, offset, progress: Animated.multiply(fraction, lyrics) }
  }, [page])

  const settle = useCallback((hide: boolean) => {
    start.current = null
    dragging.setValue(0)
    setHidden(hide)
    const toValue = hide ? distance : 0
    if (reduced) offset.setValue(toValue)
    else {
      Animated.spring(offset, {
        toValue, stiffness: 320, damping: 32, mass: 0.78, overshootClamping: true, useNativeDriver: true,
      }).start()
    }
  }, [dragging, offset, reduced])

  const begin = useCallback((y: number) => {
    const drag = { y, from: hidden ? distance : 0 }
    start.current = drag
    if (reduced) return
    // A new drag can interrupt the spring before it reaches its target.
    offset.stopAnimation(value => { if (start.current == drag) drag.from = value })
    anchor.setValue(y)
    dragging.setValue(1)
  }, [anchor, dragging, hidden, offset, reduced])

  const end = useCallback((y: number) => {
    if (start.current == null) return
    const delta = y - start.current.y
    offset.setValue(Math.max(0, Math.min(distance, start.current.from + delta)))
    settle(hidden ? delta > -34 : delta > 55)
  }, [hidden, offset, settle])

  const restore = useCallback(() => { settle(false) }, [settle])
  return useMemo(() => ({ progress, scroll, begin, end, restore, hidden }), [progress, scroll, begin, end, restore, hidden])
}

export type LyricMotion = ReturnType<typeof useLyricMotion>
