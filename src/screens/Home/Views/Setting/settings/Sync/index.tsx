import { memo } from 'react'
import { StyleSheet, Switch, View } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { login, logout, setSyncEnabled, syncNow, useAccount } from '@/core/account'
import { useI18n } from '@/lang'
import { confirmDialog, toast } from '@/utils/tools'
import Button from '../../components/Button'
import Section from '../../components/Section'
import AccountForm from './AccountForm'
import UserManagement from './UserManagement'

const showError = (error: Error) => { toast(error.message, 'long') }

export default memo(() => {
  const t = useI18n()

  const { user, enabled, busy, message, sourceError, lastSync } = useAccount()
  const { theme, accent } = useGlassColors()

  const signOut = async() => {
    if (await confirmDialog({ message: t('setting_sync_logout_hint'), confirmButtonText: t('setting_sync_logout') })) {
      await logout().catch(showError)
    }
  }

  return (
    <Section title={t('setting_sync')}>
      <View style={styles.content}>
        {user ? (
          <>
            <View style={styles.row}>
              <Text style={styles.name}>{user.username}</Text>
              <SpringPressable accessibilityRole="button" disabled={busy} contentStyle={styles.action} onPress={signOut}>
                <Text size={14} color={accent}>{t('setting_sync_logout')}</Text>
              </SpringPressable>
            </View>
            <View style={styles.row}>
              <View style={styles.copy}>
                <Text>{t('setting_sync_enable')}</Text>
                <Text size={13} color={theme['c-650']}>{t(enabled ? 'setting_sync_on' : 'setting_sync_off')}</Text>
              </View>
              <Switch accessibilityLabel={t('setting_sync_enable')} trackColor={{ true: accent }} value={enabled} disabled={busy}
                onValueChange={value => { void setSyncEnabled(value).catch(showError) }} />
            </View>
            {lastSync != null && (
              <Text size={13} color={theme['c-650']}>{t('setting_sync_last', { time: new Date(lastSync).toLocaleString() })}</Text>
            )}
          </>
        ) : (
          <>
            <Text size={13} color={theme['c-650']}>{t('setting_sync_login_hint')}</Text>
            <AccountForm busy={busy} onSubmit={(username, password) => { void login(username, password).catch(showError) }} />
          </>
        )}
        {!!sourceError && <Text accessibilityLiveRegion="polite" size={13} color={theme['c-650']}>{sourceError}</Text>}
        {!!message && <Text accessibilityLiveRegion="polite" size={13} color={theme['c-650']}>{message}</Text>}
        {user && (enabled || user.isAdmin) && (
          <View style={styles.buttons}>
            {enabled && <Button disabled={busy} onPress={() => { void syncNow().catch(showError) }}>{t('setting_sync_now')}</Button>}
            {user.isAdmin && <UserManagement busy={busy} />}
          </View>
        )}
      </View>
    </Section>
  )
})

const styles = StyleSheet.create({
  content: { marginLeft: 16, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  name: { flex: 1, fontWeight: '600' },
  action: { minHeight: 44, justifyContent: 'center' },
  copy: { flex: 1, gap: 4 },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 12 },
})
