import { memo, useEffect, useMemo, useState } from 'react'
import { Animated, StyleSheet, useAnimatedValue } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Image from '@/components/common/Image'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { MOTION_EASING, MOTION_SPRING } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { PlayerCover } from '../../PlayerSheet'
import { thumbnail } from '../components/Header'

interface Props {
  frame: { width: number, height: number }
  progress: Animated.AnimatedAddition<number>
  heart: Animated.Value
}

const Artwork = memo(({ pic, reduced }: { pic: string, reduced: boolean }) => {
  const [shown, setShown] = useState(pic)
  const [blend, setBlend] = useState<{ url: string, fade: Animated.Value }>()
  // Finish an in-flight blend before loading the latest request. Keep both native images mounted by URL.
  const next = blend?.url ?? pic

  useEffect(() => {
    if (next || !shown || blend) return
    // Local artwork is extracted asynchronously after the player's 200 ms debounce.
    const timer = setTimeout(() => { setBlend({ url: '', fade: new Animated.Value(0) }) }, 400)
    return () => { clearTimeout(timer) }
  }, [blend, next, shown])

  useEffect(() => {
    if (!blend) return
    const commit = () => {
      setShown(blend.url)
      setBlend(undefined)
    }
    if (reduced) {
      commit()
      return
    }
    const animation = Animated.timing(blend.fade, {
      toValue: 1, duration: 280, easing: MOTION_EASING.standard, useNativeDriver: true, isInteraction: false,
    })
    animation.start(({ finished }) => { if (finished) commit() })
    return () => { animation.stop() }
  }, [blend, reduced])

  const layer = (url: string, incoming: boolean) => {
    const ready = incoming && !blend ? () => { setBlend({ url, fade: new Animated.Value(0) }) } : undefined
    return (
      <Animated.View key={url} style={[StyleSheet.absoluteFill, incoming && {
        opacity: blend ? blend.fade : 0,
        transform: [{ scale: blend ? blend.fade.interpolate({ inputRange: [0, 1], outputRange: [0.97, 1] }) : 0.97 }],
      }]}>
        <Image url={url} nativeID={incoming ? undefined : NAV_SHEAR_NATIVE_IDS.playDetail_pic} style={styles.cover}
          fadeDuration={0} onLoad={ready} onError={ready} />
      </Animated.View>
    )
  }
  return (
    <>
      {layer(shown, false)}
      {next != shown && layer(next, true)}
    </>
  )
})

export default memo(({ frame, progress, heart }: Props) => {
  const { width, height } = frame
  const { pic } = usePlayerMusicInfo()
  const playing = useIsPlay()
  const reduced = useReducedMotion()
  const theme = useTheme()
  const scale = useAnimatedValue(playing ? 1 : 0.86)
  const size = Math.max(1, Math.min(width - 44, height - 18, 440))

  useEffect(() => {
    const toValue = playing ? 1 : 0.86
    if (reduced) {
      scale.setValue(toValue)
      return
    }
    const spring = Animated.spring(scale, { ...MOTION_SPRING[playing ? 'bouncy' : 'smooth'], toValue })
    spring.start()
    return () => { spring.stop() }
  }, [playing, reduced, scale])

  const { borderRadius, shadow, transform } = useMemo(() => {
    // The folded thumbnail always fits its header slot, including when paused.
    const fold = progress.interpolate({
      inputRange: [0, 0.68, 0.82, 0.9, 1],
      outputRange: [0, 0.86, 0.98, 1, 1],
      extrapolate: 'clamp',
    })
    const large = Animated.subtract(1, fold)
    const depth = Animated.multiply(large, scale.interpolate({
      inputRange: [0.86, 1], outputRange: [0, 1], extrapolate: 'clamp',
    }))
    return {
      borderRadius: fold.interpolate({ inputRange: [0, 0.65, 1], outputRange: [17, 24, size * 9 / thumbnail.size] }),
      shadow: {
        elevation: depth.interpolate({ inputRange: [0, 1], outputRange: [2, 17] }),
        shadowOpacity: depth.interpolate({ inputRange: [0, 1], outputRange: [0.08, 0.28] }),
        shadowRadius: depth.interpolate({ inputRange: [0, 1], outputRange: [4, 18] }),
      },
      transform: [
        { translateX: Animated.multiply(fold, thumbnail.left + (thumbnail.size - width) / 2) },
        { translateY: Animated.multiply(fold, thumbnail.top + (thumbnail.size - height) / 2) },
        { scale: Animated.add(Animated.multiply(large, scale), Animated.multiply(fold, thumbnail.size / size)) },
      ],
    }
  }, [height, progress, scale, size, width])

  return (
    <PlayerCover frame={frame}>
      <Animated.View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants"
        style={[styles.shadow, shadow, {
          width: size,
          height: size,
          left: (width - size) / 2,
          top: (height - size) / 2,
          backgroundColor: theme['c-050'],
          borderRadius,
          transform,
        }]}>
        <Animated.View style={[styles.clip, { borderRadius }]}>
          <Artwork pic={pic ?? ''} reduced={reduced} />
          <Animated.View style={[styles.rim, { borderRadius }]} />
          <Animated.View style={[styles.heart, {
            opacity: heart.interpolate({ inputRange: [0, 0.5, 1.45, 2], outputRange: [0, 1, 1, 0] }),
            transform: [{ scale: reduced ? 1 : heart.interpolate({ inputRange: [0, 0.8, 1.25, 2], outputRange: [0.55, 1.14, 1, 1.06] }) }],
          }]}>
            <AppIcon name="heart" filled size={Math.min(108, size * 0.36)} color={theme['c-primary']} style={styles.glow} />
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </PlayerCover>
  )
})

const styles = StyleSheet.create({
  shadow: { position: 'absolute', shadowColor: '#33252e', shadowOffset: { width: 0, height: 8 } },
  clip: { flex: 1, overflow: 'hidden' },
  cover: { width: '100%', height: '100%' },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: 0.75, borderColor: 'rgba(255,255,255,0.22)' },
  heart: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  glow: { textShadowColor: '#ffffffea', textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 16 },
})
