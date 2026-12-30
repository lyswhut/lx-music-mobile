import { useRef } from 'react'
import { Animated, Pressable, StyleSheet } from 'react-native'
import { Icon } from '@/components/common/Icon'
import { togglePlay } from '@/core/player/player'
import { useI18n } from '@/lang'
import { useIsPlay } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { haptic } from '@/utils/haptics'

export default ({ compact = false }: { compact?: boolean }) => {
  const theme = useTheme()
  const t = useI18n()
  const action = useIsPlay() ? 'pause' : 'play'
  const scale = useRef(new Animated.Value(1)).current
  const animate = (toValue: number) => {
    Animated.spring(scale, { toValue, stiffness: 430, damping: 28, mass: 0.6, useNativeDriver: true }).start()
  }

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={t(action)}
      onPress={() => {
        haptic.impact()
        togglePlay()
      }}
      onPressIn={() => { animate(0.91) }}
      onPressOut={() => { animate(1) }}
    >
      <Animated.View style={[
        styles.button,
        compact ? styles.compact : styles.full,
        { transform: [{ scale }] },
      ]}>
        <Icon name={action} color={theme['c-font']} rawSize={compact ? 20 : 38} style={action == 'play' && styles.play} />
      </Animated.View>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compact: {
    width: 48,
    height: 48,
  },
  full: {
    width: 64,
    height: 64,
  },
  play: {
    paddingLeft: 2,
  },
})
