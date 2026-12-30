import { memo, useCallback, type ReactNode } from 'react'
import { Animated, Pressable, useAnimatedValue, type PressableProps, type StyleProp, type ViewStyle } from 'react-native'
import { MOTION_SPRING } from '@/theme/motion'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

export interface SpringPressableProps extends Omit<PressableProps, 'style' | 'children'> {
  children: ReactNode
  style?: StyleProp<ViewStyle>
  contentStyle?: StyleProp<ViewStyle>
  scaleTo?: number
  activeOpacity?: number
  haptic?: boolean
}

export default memo(({
  children,
  style,
  contentStyle,
  scaleTo = 0.95,
  activeOpacity = 0.9,
  haptic: withHaptic = false,
  onPress,
  onPressIn,
  onPressOut,
  disabled,
  ...props
}: SpringPressableProps) => {
  const reduced = useReducedMotion()
  const phase = useAnimatedValue(0)
  const opacity = phase.interpolate({ inputRange: [0, 1], outputRange: [1, activeOpacity], extrapolate: 'clamp' })
  const scale = phase.interpolate({ inputRange: [0, 1], outputRange: [1, scaleTo] })

  const animate = useCallback((pressed: boolean) => {
    const toValue = pressed ? 1 : 0
    if (reduced) phase.setValue(toValue)
    else Animated.spring(phase, { ...MOTION_SPRING[pressed ? 'snappy' : 'bouncy'], toValue }).start()
  }, [phase, reduced])

  return (
    <Pressable
      {...props}
      disabled={disabled}
      style={style}
      onPress={withHaptic && onPress ? e => {
        haptic.tick()
        onPress(e)
      } : onPress}
      onPressIn={e => {
        animate(true)
        onPressIn?.(e)
      }}
      onPressOut={e => {
        animate(false)
        onPressOut?.(e)
      }}
    >
      <Animated.View style={[contentStyle, { opacity, transform: [{ scale: reduced ? 1 : scale }] }]}>
        {children}
      </Animated.View>
    </Pressable>
  )
})
