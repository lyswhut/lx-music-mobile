import { useEffect } from 'react'
import { Animated, StyleSheet, useAnimatedValue, View } from 'react-native'
import { useI18n } from '@/lang'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useIsPlay } from '@/store/player/hook'
import { createTimingConfig, MOTION_SPRING } from '@/theme/motion'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

const SkipButton = ({ back, compact }: { back: boolean, compact: boolean }) => {
  const t = useI18n()
  const reduced = useReducedMotion()
  const offset = useAnimatedValue(0)
  const move = (toValue: number) => {
    if (reduced) offset.setValue(0)
    else Animated.spring(offset, { ...MOTION_SPRING.snappy, toValue }).start()
  }
  return (
    <SpringPressable
      accessibilityRole="button" accessibilityLabel={t(back ? 'play_prev' : 'play_next')}
      scaleTo={0.9} style={styles.slot} contentStyle={[styles.button, compact && styles.shortButton]}
      onPressIn={() => { move(back ? -4 : 4) }} onPressOut={() => { move(0) }}
      onPress={() => { void (back ? playPrev() : playNext()) }}
    >
      <Animated.View style={{ transform: [{ translateX: offset }] }}>
        <AppIcon name={back ? 'prev' : 'next'} filled size={compact ? 30 : 38} />
      </Animated.View>
    </SpringPressable>
  )
}

const PlayButton = ({ compact }: { compact: boolean }) => {
  const t = useI18n()
  const playing = useIsPlay()
  const reduced = useReducedMotion()
  const { accent, theme } = useGlassColors()
  const radius = compact ? 24 : 32
  const glow = useAnimatedValue(0)
  const illuminate = (pressed: boolean) => {
    Animated.timing(glow, {
      ...createTimingConfig(pressed ? 'instant' : 'fast', reduced, 'decelerate'),
      toValue: pressed ? 1 : 0,
      isInteraction: false,
    }).start()
  }
  const phase = useAnimatedValue(playing ? 1 : 0)
  useEffect(() => {
    const toValue = playing ? 1 : 0
    if (reduced) {
      phase.setValue(toValue)
      return
    }
    const transition = Animated.spring(phase, { ...MOTION_SPRING.snappy, toValue })
    transition.start()
    return () => { transition.stop() }
  }, [phase, playing, reduced])

  const glyph = (name: 'play' | 'pause') => {
    const opacity = phase.interpolate({
      inputRange: [0, 1], outputRange: name == 'play' ? [1, 0] : [0, 1], extrapolate: 'clamp',
    })
    const scale = opacity.interpolate({ inputRange: [0, 1], outputRange: [0.62, 1] })
    return (
      <Animated.View importantForAccessibility="no-hide-descendants" style={[styles.icon, { opacity, transform: [{ scale }] }]}>
        <AppIcon name={name} filled size={compact ? 34 : 42} />
      </Animated.View>
    )
  }
  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={t(playing ? 'pause' : 'play')}
      scaleTo={0.93} activeOpacity={1} contentStyle={[styles.button, compact && styles.shortButton, styles.disc, { shadowColor: accent }]}
      onPressIn={() => { illuminate(true) }} onPressOut={() => { illuminate(false) }}
      onPress={() => {
        haptic.impact()
        togglePlay()
      }}>
      <Animated.View pointerEvents="none" style={[styles.halo, {
        backgroundColor: accent,
        opacity: glow.interpolate({ inputRange: [0, 1], outputRange: [0.06, 0.21] }),
      }]} />
      <Glass live variant="lens" radius={radius} />
      <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, {
        opacity: glow, borderRadius: radius, backgroundColor: theme['c-primary-alpha-900'],
      }]} />
      {glyph('play')}
      {glyph('pause')}
    </SpringPressable>
  )
}

export default ({ compact }: { compact: boolean }) => {
  return (
    <View style={[styles.controls, compact && styles.shortControls]}>
      <SkipButton compact={compact} back />
      <PlayButton compact={compact} />
      <SkipButton compact={compact} back={false} />
    </View>
  )
}

const styles = StyleSheet.create({
  controls: {
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    maxWidth: 346,
    marginVertical: 14,
  },
  shortControls: { marginVertical: 2 },
  shortButton: { width: 48, height: 48, borderRadius: 24 },
  disc: { backgroundColor: '#ffffff01', elevation: 5, shadowOpacity: 0.2, shadowRadius: 12, shadowOffset: { width: 0, height: 4 } },
  halo: { position: 'absolute', top: -4, left: -4, right: -4, bottom: -4, borderRadius: 36 },
  icon: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  slot: {
    flex: 1,
    alignItems: 'center',
  },
  button: {
    width: 64,
    height: 64,
    borderRadius: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
