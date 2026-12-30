import { memo } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const enabled = useSettingValue('player.loudnessNorm')

  return (
    <View style={styles.row}>
      <View style={styles.copy}>
        <Text>{t('setting_loudness_norm')}</Text>
        <Text size={13} color={theme['c-650']}>{t('setting_loudness_norm_desc')}</Text>
      </View>
      <Switch value={enabled} accessibilityLabel={t('setting_loudness_norm')} trackColor={{ true: theme['c-primary'] }}
        onValueChange={value => { updateSetting({ 'player.loudnessNorm': value }) }} />
    </View>
  )
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginLeft: 15, paddingVertical: 10, gap: 10 },
  copy: { flex: 1, gap: 4 },
})
