import { memo } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const enabled = useSettingValue('player.autoDrivingMode')

  return (
    <>
      <View style={styles.row}>
        <Text style={styles.label}>{t('setting_auto_driving_mode')}</Text>
        <Switch value={enabled} accessibilityLabel={t('setting_auto_driving_mode')} trackColor={{ true: theme['c-primary'] }}
          onValueChange={value => { updateSetting({ 'player.autoDrivingMode': value }) }} />
      </View>
      <SpringPressable accessibilityRole="button" onPress={() => { global.app_event.openDrivingMode() }}
        style={styles.entry} contentStyle={[styles.button, { backgroundColor: theme['c-primary-alpha-900'] }]}>
        <AppIcon name="car" size={20} color={theme['c-primary']} />
        <Text size={14} color={theme['c-primary']}>{t('driving_mode_enter')}</Text>
      </SpringPressable>
    </>
  )
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginLeft: 15, minHeight: 48, gap: 10 },
  label: { flex: 1 },
  entry: { alignSelf: 'flex-start', marginLeft: 15, marginVertical: 6 },
  button: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 15, borderRadius: 22 },
})
