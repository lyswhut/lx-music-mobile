import { useEffect, type ReactNode } from 'react'
import { Animated, useAnimatedValue } from 'react-native'
import { createTimingConfig } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

export default ({ children }: { children: ReactNode }) => {
  const reduced = useReducedMotion()
  const enter = useAnimatedValue(reduced ? 1 : 0)
  useEffect(() => {
    if (reduced) {
      enter.setValue(1)
      return
    }
    const animation = Animated.timing(enter, { ...createTimingConfig('slow', false, 'decelerate'), toValue: 1, isInteraction: false })
    animation.start()
    return () => { animation.stop() }
  }, [enter, reduced])

  return (
    <Animated.View style={{ flexGrow: 1, opacity: enter, transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }] }}>
      {children}
    </Animated.View>
  )
}
