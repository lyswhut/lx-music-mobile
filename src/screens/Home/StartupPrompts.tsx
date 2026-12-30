import { useState } from 'react'
import { ScrollView, StyleSheet } from 'react-native'
import TasteOnboardingModal from '@/components/TasteOnboardingModal'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import Text from '@/components/common/Text'
import { login, useAccount } from '@/core/account'
import { useI18n } from '@/lang'
import { returningToSync } from '@/plugins/accountStorage'
import { useSettingValue } from '@/store/setting/hook'
import { toast } from '@/utils/tools'
import AccountForm from './Views/Setting/settings/Sync/AccountForm'

export default () => {
  const t = useI18n()
  const { theme } = useGlassColors()
  const { user, busy } = useAccount()
  const agreed = useSettingValue('common.isAgreePact')
  const [dismissed, setDismissed] = useState(false)

  if (!agreed) return null
  if (user != null || dismissed || returningToSync()) return <TasteOnboardingModal />

  return (
    <GlassSheet title={t('setting_sync_login')} onClose={() => { setDismissed(true) }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text size={15}>{t('setting_sync_login_later')}</Text>
        <AccountForm busy={busy} onSubmit={(username, password) => {
          void login(username, password).catch((error: Error) => { toast(error.message, 'long') })
        }} />
        <Text size={13} color={theme['c-650']}>{t('setting_sync_login_hint')}</Text>
      </ScrollView>
    </GlassSheet>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 20, gap: 14 },
})
