import { useLayoutEffect, useRef, useState } from 'react'
import { Animated, Image, StyleSheet } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useGlassColors } from '@/components/common/Glass'
import { defaultHeaders } from '@/components/common/Image'
import { getDayPeriod } from '@/core/homeLayout'
import { coverUrl } from '@/utils/cover'
import { glowMask, temperature } from './AtmosphereHeader'

interface Props {
  /** Raw cover of whatever the user is listening to, or is about to. */
  pic?: string | null
  /** Traditional seasonal/festival colour used when no artwork is shown. */
  fallbackColor?: string
  /** True when Today extends all the way behind the status bar (no top cutoff needed). */
  immersive?: boolean
  scrollY: Animated.Value
  reduced: boolean
}

const HEIGHT = 340

// The page takes a soft atmospheric tint from the music, blooming cleanly from the top edge.
export default ({ pic, fallbackColor, immersive = false, scrollY, reduced }: Props) => {
  const { theme } = useGlassColors()
  const resolved = coverUrl(pic, 220)
  const uri = resolved?.length ? resolved : null
  const [shown, setShown] = useState(uri)
  const fade = useRef(new Animated.Value(0)).current

  useLayoutEffect(() => {
    fade.setValue(0)
    if (reduced || !uri) setShown(uri)
    return () => { fade.stopAnimation() }
  }, [fade, reduced, uri])

  // Keep the loaded layer until the replacement has decoded, then cross-fade.
  const reveal = () => {
    Animated.timing(fade, { toValue: 1, duration: 520, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setShown(uri)
    })
  }

  const artOpacity = theme.isDark ? 0.28 : 0.18
  const tint = theme['c-content-background']
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.wash, !reduced && {
        opacity: scrollY.interpolate({ inputRange: [0, 240], outputRange: [1, 0], extrapolate: 'clamp' }),
        transform: [{ translateY: scrollY.interpolate({ inputRange: [0, 300], outputRange: [0, -72], extrapolate: 'clamp' }) }],
      }]}>
      {!shown && <Image source={glowMask} resizeMode="stretch"
        style={[styles.fill, styles.glow, { tintColor: fallbackColor ?? temperature[getDayPeriod()], opacity: theme.isDark ? 0.22 : 0.16 }]} />}
      {!!shown && <Image key={shown} source={{ uri: shown, headers: defaultHeaders }} resizeMode="cover" blurRadius={38} fadeDuration={0}
        style={[styles.fill, { opacity: artOpacity }]} />}
      {!!uri && uri != shown && !reduced && (
        <Animated.Image key={uri} source={{ uri, headers: defaultHeaders }} resizeMode="cover" blurRadius={38} fadeDuration={0}
          onLoad={reveal} onError={() => { setShown(null) }}
          style={[styles.fill, { opacity: fade.interpolate({ inputRange: [0, 1], outputRange: [0, artOpacity] }) }]} />
      )}
      {!immersive && <Image source={cardFadeImage} resizeMode="stretch" style={[styles.topFade, { tintColor: tint }]} />}
      <Image source={cardFadeImage} resizeMode="stretch" style={[styles.bottomFade, { tintColor: tint }]} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wash: { position: 'absolute', top: 0, left: 0, right: 0, height: HEIGHT, overflow: 'hidden' },
  fill: { ...StyleSheet.absoluteFillObject },
  glow: { top: -80, height: HEIGHT + 20 },
  topFade: { position: 'absolute', top: 0, width: '100%', height: '24%', transform: [{ rotate: '180deg' }] },
  bottomFade: { position: 'absolute', bottom: 0, width: '100%', height: '76%' },
})
