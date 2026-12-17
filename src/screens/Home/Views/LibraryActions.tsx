import { StyleSheet } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import { setNavActiveId } from '@/core/common'
import { useI18n } from '@/lang'

export default () => {
  const t = useI18n()
  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={t('nav_setting')}
      contentStyle={styles.action} onPress={() => { setNavActiveId('nav_setting') }}>
      <Glass radius={22} variant="chip" live />
      <AppIcon name="settings" size={22} />
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  action: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    shadowColor: '#454552',
    shadowOpacity: 0.09,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 3 },
  },
})
