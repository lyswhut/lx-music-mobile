import { memo, useEffect, useRef, type ReactNode } from 'react'
import { Animated, useAnimatedValue, type StyleProp, type ViewStyle } from 'react-native'
import { MOTION_SPRING } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

interface Props {
  index?: number
  delay?: number
  distance?: number
  style?: StyleProp<ViewStyle>
  children: ReactNode
}

export const StaggerReveal = memo(({ index = 0, delay = 0, distance = 14, style, children }: Props) => {
  const reduced = useReducedMotion()
  const progress = useAnimatedValue(reduced ? 1 : 0)
  const startDelay = useRef(reduced ? null : delay + Math.min(index, 6) * 45)

  useEffect(() => {
    if (reduced) {
      startDelay.current = null
      progress.setValue(1)
      return
    }
    if (startDelay.current == null) return
    const reveal = Animated.spring(progress, {
      ...MOTION_SPRING.smooth,
      toValue: 1,
      delay: startDelay.current,
      isInteraction: false,
      overshootClamping: true,
    })
    reveal.start()
    return () => { reveal.stop() }
  }, [progress, reduced])

  const translateY = progress.interpolate({ inputRange: [0, 1], outputRange: [distance, 0] })
  return (
    <Animated.View style={[style, !reduced && { opacity: progress, transform: [{ translateY }] }]}>
      {children}
    </Animated.View>
  )
})

export default StaggerReveal
