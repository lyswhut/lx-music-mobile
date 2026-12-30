import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import Text from './Text'

export type BadgeType = 'normal' | 'secondary' | 'tertiary' | 'offline'

export default memo(({ type = 'normal', children }: {
  type?: BadgeType
  children: string
}) => {
  const theme = useTheme()
  const color = {
    normal: theme['c-850'],
    secondary: theme['c-primary-dark-500'],
    tertiary: theme['c-750'],
    offline: theme.isDark ? '#82deba' : '#17674e',
  }[type]
  return (
    <View style={styles.pill}>
      <View style={[styles.tint, { backgroundColor: color, opacity: theme.isDark ? 0.12 : 0.065 }]} />
      <View style={[styles.rim, { borderColor: color }]} />
      <Text style={styles.text} size={10} numberOfLines={1} color={color}>{children}</Text>
    </View>
  )
})

const styles = StyleSheet.create({
  pill: { alignSelf: 'center', marginRight: 5, paddingHorizontal: 5, paddingVertical: 1 },
  tint: { ...StyleSheet.absoluteFillObject, borderRadius: 6 },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, opacity: 0.42 },
  text: { fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: 0.2, includeFontPadding: false },
})

