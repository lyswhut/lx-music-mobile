import { Easing } from 'react-native'

export const MOTION_DURATION = { instant: 120, fast: 180, normal: 260, slow: 380, sheet: 320 } as const

export const MOTION_SPRING = {
  snappy: { tension: 320, friction: 26, useNativeDriver: true },
  smooth: { tension: 210, friction: 24, useNativeDriver: true },
  bouncy: { tension: 240, friction: 16, useNativeDriver: true },
} as const

export const MOTION_EASING = {
  standard: Easing.bezier(0.4, 0, 0.2, 1),
  decelerate: Easing.bezier(0, 0, 0.2, 1),
  accelerate: Easing.bezier(0.4, 0, 1, 1),
} as const

export const createSpringConfig = (preset: keyof typeof MOTION_SPRING, reduced = false) => reduced
  ? { stiffness: 2500, damping: 100, overshootClamping: true, useNativeDriver: true }
  : MOTION_SPRING[preset]

export const createTimingConfig = (
  duration: keyof typeof MOTION_DURATION,
  reduced = false,
  easing: keyof typeof MOTION_EASING | typeof Easing.linear = 'standard',
) => ({
  duration: reduced ? 0 : MOTION_DURATION[duration],
  easing: typeof easing == 'string' ? MOTION_EASING[easing] : easing,
  useNativeDriver: true,
})
