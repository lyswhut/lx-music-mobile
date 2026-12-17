import { memo, useEffect, useMemo, useRef } from 'react'
import { Animated, StyleSheet } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import Image from '@/components/common/Image'
import { useTheme } from '@/store/theme/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { thumbnail } from './components/Header'

interface Props {
  frame: { width: number, height: number }
  progress: Animated.AnimatedAddition<number>
  heart: Animated.Value
}

export default memo(({ frame: { width, height }, progress, heart }: Props) => {
  const { pic } = usePlayerMusicInfo()
  const playing = useIsPlay()
  const theme = useTheme()
  const reduced = useReducedMotion()
  const scale = useRef(new Animated.Value(playing ? 1 : 0.94)).current
  const size = Math.max(1, Math.min(width - 44, height - 18, 440))

  useEffect(() => {
    Animated.spring(scale, { toValue: playing ? 1 : 0.94, stiffness: 185, damping: 24, useNativeDriver: true }).start()
  }, [playing, scale])

  const motion = useMemo(() => {
    // Reach the header before the first lyric passes the thumbnail's right edge.
    const fold = progress.interpolate({
      inputRange: [0, 0.68, 0.82, 0.9, 1],
      outputRange: [0, 0.86, 0.98, 1, 1],
      extrapolate: 'clamp',
    })
    const travel = (distance: number) => fold.interpolate({ inputRange: [0, 1], outputRange: [0, distance] })
    // Pause only shrinks the full cover. The thumbnail always fits its slot.
    const large = Animated.multiply(Animated.subtract(1, fold), scale)
    return {
      elevation: fold.interpolate({ inputRange: [0, 1], outputRange: [17, 2] }),
      borderRadius: fold.interpolate({ inputRange: [0, 0.65, 1], outputRange: [17, 24, size * 9 / thumbnail.size] }),
      transform: [
        { translateX: travel(thumbnail.left + (thumbnail.size - width) / 2) },
        { translateY: travel(thumbnail.top + (thumbnail.size - height) / 2) },
        { scale: Animated.add(large, travel(thumbnail.size / size)) },
      ],
    }
  }, [height, progress, scale, size, width])

  return (
    <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={[styles.shadow, motion, {
      width: size,
      height: size,
      left: (width - size) / 2,
      top: (height - size) / 2,
      backgroundColor: theme['c-050'],
    }]}>
      <Image url={pic} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic} style={styles.cover} />
      <Animated.View style={[styles.heart, {
        opacity: heart.interpolate({ inputRange: [0, 0.5, 1.45, 2], outputRange: [0, 1, 1, 0] }),
        transform: [{ scale: reduced ? 1 : heart.interpolate({ inputRange: [0, 0.8, 1.25, 2], outputRange: [0.55, 1.14, 1, 1.06] }) }],
      }]}>
        <MaterialIcons name="favorite" size={Math.min(108, size * 0.36)} color={theme['c-primary']} style={styles.glow} />
      </Animated.View>
    </Animated.View>
  )
})

const styles = StyleSheet.create({
  shadow: { position: 'absolute', overflow: 'hidden', shadowColor: '#33252e' },
  cover: { width: '100%', height: '100%' },
  heart: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  glow: { textShadowColor: '#ffffffea', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 16 },
})
