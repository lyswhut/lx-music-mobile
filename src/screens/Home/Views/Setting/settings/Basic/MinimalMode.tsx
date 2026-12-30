import { memo } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { haptic } from '@/utils/haptics'

const tabs = [
  { icon: 'home', label: 'minimal_tab_discover' },
  { icon: 'heart', label: 'minimal_tab_favorites' },
  { icon: 'search', label: 'minimal_tab_search' },
] as const

const setMinimalMode = (next: boolean) => {
  haptic.confirm()
  updateSetting({ 'common.minimalMode': next })
}

export default memo(() => {
  const t = useI18n()
  const enabled = useSettingValue('common.minimalMode')
  const { theme, accent, primaryText, chipBg, surface, hairline } = useGlassColors()

  return (
    <View style={[styles.card, {
      backgroundColor: enabled ? theme['c-primary-alpha-900'] : surface,
      borderColor: enabled ? theme['c-primary-alpha-700'] : hairline,
    }]}>
      <View style={styles.header}>
        <View style={[styles.icon, { backgroundColor: enabled ? accent : chipBg }]}>
          <AppIcon name="sparkles" size={21} color={enabled ? primaryText : accent} />
        </View>
        <Text size={17} style={styles.title}>{t('setting_minimal_mode')}</Text>
        <Switch hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
          accessibilityLabel={t('setting_minimal_mode')} accessibilityHint={t('setting_minimal_mode_desc')}
          value={enabled} trackColor={{ true: accent }} onValueChange={setMinimalMode} />
      </View>
      <Text size={13} color={theme['c-750']}>{t('setting_minimal_mode_desc')}</Text>
      <View style={styles.preview} importantForAccessibility="no-hide-descendants" accessibilityElementsHidden>
        {tabs.map(({ icon, label }) => (
          <View key={icon} style={[styles.pill, { backgroundColor: chipBg }]}>
            <AppIcon name={icon} size={14} color={icon == 'home' ? accent : theme['c-700']} />
            <Text size={12} color={theme['c-800']} numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{t(label)}</Text>
          </View>
        ))}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  card: { marginLeft: 15, marginBottom: 20, padding: 14, borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, gap: 9 },
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 10 },
  icon: { width: 34, height: 34, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  title: { flex: 1, fontWeight: '700', letterSpacing: -0.3 },
  preview: { flexDirection: 'row', gap: 6, marginTop: 3, maxWidth: 340 },
  pill: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4, paddingHorizontal: 5, minHeight: 28, borderRadius: 14 },
  label: { flexShrink: 1, fontWeight: '600' },
})
