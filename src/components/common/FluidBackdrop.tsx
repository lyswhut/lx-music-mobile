import { memo, useLayoutEffect, useRef, useState } from 'react'
import { Animated, Image, Platform, requireNativeComponent, StyleSheet, View, type ViewProps, type ViewStyle } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { coverUrl } from '@/utils/cover'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { Backdrop } from './Glass'
import { defaultHeaders } from './Image'

const FluidView = Platform.OS == 'android' && Platform.Version >= 33
  ? requireNativeComponent<ViewProps & { picUrl?: string | null, playing: boolean, dark: boolean }>('LXFluidBgView')
  : null

const BlurredArtwork = ({ uri, dark, reduced }: { uri?: string | null, dark: boolean, reduced: boolean }) => {
  const [shown, setShown] = useState(uri)
  const fade = useRef(new Animated.Value(0)).current

  useLayoutEffect(() => {
    fade.setValue(0)
    if (reduced || !uri) setShown(uri)
    return () => { fade.stopAnimation() }
  }, [fade, reduced, uri])

  // Keep the loaded layer in place until the replacement has actually decoded.
  const reveal = () => {
    Animated.timing(fade, { toValue: 1, duration: 360, useNativeDriver: true }).start(({ finished }) => {
      if (finished) setShown(uri)
    })
  }

  return (
    <>
      {!!shown && (
        <Animated.Image
          key={shown}
          source={{ uri: shown, headers: defaultHeaders }}
          resizeMode="cover"
          blurRadius={38}
          fadeDuration={0}
          style={styles.art}
        />
      )}
      {!!uri && uri != shown && !reduced && (
        <Animated.Image
          key={uri}
          source={{ uri, headers: defaultHeaders }}
          resizeMode="cover"
          blurRadius={38}
          fadeDuration={0}
          onLoad={reveal}
          onError={() => { setShown(null) }}
          style={[styles.art, { opacity: fade }]}
        />
      )}
      <View style={[StyleSheet.absoluteFill, { backgroundColor: dark ? 'rgba(14,14,20,0.66)' : 'rgba(248,249,253,0.71)' }]} />
      <Image
        source={cardFadeImage}
        resizeMode="stretch"
        style={[styles.art, { opacity: dark ? 0.34 : 0.14, tintColor: dark ? '#0b0b10' : '#ffffff' }]}
      />
    </>
  )
}

export default memo(({ pic, playing = false, style }: { pic?: string | null, playing?: boolean, style?: ViewStyle }) => {
  const { isDark } = useTheme()
  const quality = useSettingValue('common.glassQuality')
  const reduced = useReducedMotion()
  const uri = coverUrl(pic, 220)
  return (
    <Backdrop style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {FluidView && quality != 'low' && !reduced
        ? <FluidView style={StyleSheet.absoluteFill} picUrl={uri} playing={playing} dark={isDark} />
        : <BlurredArtwork uri={uri?.startsWith('/') ? 'file://' + uri : uri} dark={isDark} reduced={reduced} />}
    </Backdrop>
  )
})

const styles = StyleSheet.create({
  art: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
})
