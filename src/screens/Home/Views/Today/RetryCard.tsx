import { StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { GLASS_RADII, useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { haptic } from '@/utils/haptics'

interface Props {
  message: string
  onRetry: () => void
}

// An inline failure state: it says what went wrong and offers one obvious way out.
export default ({ message, onRetry }: Props) => {
  const { theme, accent, surface, hairline, specularTop } = useGlassColors()
  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={message} scaleTo={0.985}
      style={styles.wrap}
      contentStyle={[styles.card, { backgroundColor: surface, borderColor: hairline, borderTopColor: specularTop }]}
      onPress={() => {
        haptic.tick()
        onRetry()
      }}>
      <AppIcon name="warning" size={18} color={theme['c-650']} accessible={false} />
      <Text accessibilityLiveRegion="polite" size={13.5} color={theme['c-750']} style={styles.message}>{message}</Text>
      <View style={[styles.action, { backgroundColor: theme['c-primary-alpha-900'] }]}>
        <AppIcon name="refresh" size={16} color={accent} accessible={false} />
      </View>
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  wrap: { marginTop: 14 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 52, paddingLeft: 14, paddingRight: 8, paddingVertical: 6, borderRadius: GLASS_RADII.card, borderWidth: StyleSheet.hairlineWidth },
  message: { flex: 1 },
  action: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
})
