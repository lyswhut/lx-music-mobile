import { memo } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { useLayout } from '@/utils/hooks'

interface Props {
  size?: number
  variant?: 'artwork' | 'search' | 'playlist'
  style?: StyleProp<ViewStyle>
}

const rings = {
  artwork: [0.92, 0.72, 0.54],
  search: [0.98, 0.77, 0.56],
  playlist: [0.8, 0.7, 0.6, 0.5],
}
const wave = [0.34, 0.72, 1, 0.58, 0.38]

export default memo(({ size, variant = 'artwork', style }: Props) => {
  const theme = useTheme()
  const { width, height, onLayout } = useLayout()
  const edge = size ?? Math.min(width, height)
  const core = edge * (variant == 'search' ? 0.45 : 0.38)
  const bar = core * 0.078
  const accent = theme['c-primary']

  return (
    <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      onLayout={size == null ? onLayout : undefined}
      style={[styles.frame, size == null ? styles.fill : { width: size, height: size },
        { backgroundColor: theme.isDark ? '#24252b' : '#f7f7fa' }, style]}>
      <View style={[StyleSheet.absoluteFill, { backgroundColor: accent, opacity: theme.isDark ? 0.09 : 0.065 }]} />
      {rings[variant].map((ratio, index) => {
        const diameter = edge * ratio
        return <View key={ratio} style={[styles.ring, {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          borderColor: accent,
          opacity: 0.13 + index * 0.08,
          backgroundColor: variant == 'playlist' && !index ? accent : 'transparent',
        }]} />
      })}
      <View style={[styles.core, {
        width: core,
        height: core,
        borderRadius: core / 2,
        gap: bar * 0.78,
        backgroundColor: variant == 'playlist' ? theme['c-content-background'] : theme['c-primary-alpha-900'],
      }]}>
        {wave.map(level => <View key={level} style={{
          width: bar, height: core * 0.66 * level, borderRadius: bar / 2, backgroundColor: theme['c-primary-dark-200'],
        }} />)}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  fill: { width: '100%', height: '100%' },
  ring: { position: 'absolute', borderWidth: StyleSheet.hairlineWidth },
  core: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
})
