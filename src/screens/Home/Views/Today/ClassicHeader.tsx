import { StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'

interface Props {
  onRefresh: () => void
  onEdit: () => void
}

// The classic 34px "首页" large title + circular frosted glass refresh button used by Atmosphere & Classic styles.
export default ({ onRefresh, onEdit }: Props) => {
  const t = useI18n()
  const { theme, accent, chipBg, hairline, specularTop } = useGlassColors()
  return (
    <View style={styles.header}>
      <Text accessibilityRole="header" numberOfLines={1} size={34} style={styles.title} onLongPress={onEdit}>
        {t('nav_today')}
      </Text>
      <SpringPressable
        accessibilityRole="button"
        accessibilityLabel={t('home_refresh')}
        scaleTo={0.88}
        contentStyle={[styles.action, { backgroundColor: chipBg, shadowColor: theme.isDark ? accent : '#343245' }]}
        onPress={() => {
          haptic.tick()
          onRefresh()
        }}
      >
        <Glass variant="chip" radius={22} />
        <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />
        <AppIcon name="refresh" size={21} />
      </SpringPressable>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 62, gap: 10, paddingBottom: 4 },
  title: { flex: 1, fontWeight: '800', letterSpacing: -1.05, includeFontPadding: false },
  action: {
    width: 44,
    height: 44,
    borderRadius: 22,
    elevation: 5,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    alignItems: 'center',
    justifyContent: 'center',
  },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 22, borderWidth: 0.75 },
})
