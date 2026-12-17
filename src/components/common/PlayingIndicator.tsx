import { memo, useEffect, useState } from 'react'
import { Animated, Easing, StyleSheet, useAnimatedValue, View } from 'react-native'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

interface Props {
  playing: boolean
  color?: string
  size?: number
}

const waves = [
  { duration: 1380, heights: [0.42, 0.86, 0.31, 0.65, 0.28, 0.74, 0.42] },
  { duration: 1170, heights: [0.92, 0.38, 0.76, 0.29, 1, 0.49, 0.92] },
  { duration: 1520, heights: [0.63, 0.27, 0.94, 0.46, 0.82, 0.32, 0.63] },
  { duration: 1290, heights: [0.35, 0.72, 0.25, 0.84, 0.41, 0.64, 0.35] },
]

export default memo(({ playing, color = '#ffffff', size = 16 }: Props) => {
  const reduced = useReducedMotion()
  const amplitude = useAnimatedValue(playing ? 1 : 0)
  const [bars] = useState(() => waves.map(({ duration, heights }) => {
    const phase = new Animated.Value(0)
    const wave = phase.interpolate({ inputRange: [0, 1, 2, 3, 4, 5, 6], outputRange: heights })
    return { duration, phase, scaleY: Animated.multiply(amplitude, wave) }
  }))

  useEffect(() => {
    const toValue = playing ? 1 : 0
    if (reduced) {
      amplitude.setValue(toValue)
      bars.forEach(({ phase }) => { phase.setValue(0) })
      return
    }
    const loops = playing ? bars.map(({ phase, duration }) => {
      phase.setValue(0)
      return Animated.loop(Animated.timing(phase, {
        toValue: 6, duration, easing: Easing.linear, isInteraction: false, useNativeDriver: true,
      }))
    }) : []
    const animation = Animated.parallel([
      Animated.timing(amplitude, { toValue, duration: 190, isInteraction: false, useNativeDriver: true }),
      ...loops,
    ])
    animation.start()
    return () => { animation.stop() }
  }, [amplitude, bars, playing, reduced])

  const width = size * 0.16
  const dot = { width, height: width, borderRadius: width / 2, backgroundColor: color }

  return (
    <View style={[styles.wrap, { height: size, gap: size * 0.12 }]}>
      {bars.map(({ duration, scaleY }) => (
        <View key={duration} style={dot}>
          <Animated.View style={[dot, { height: size, top: (width - size) / 2, transform: [{ scaleY }] }]} />
        </View>
      ))}
    </View>
  )
})

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
})
