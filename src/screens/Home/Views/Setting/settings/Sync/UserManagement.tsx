import { useState } from 'react'
import { StyleSheet, View } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { type AccountUser, createUser, deleteUser, listUsers, updateUser } from '@/core/account'
import { useI18n } from '@/lang'
import { confirmDialog, toast } from '@/utils/tools'
import Button from '../../components/Button'
import AccountForm from './AccountForm'

export default ({ busy }: { busy: boolean }) => {
  const t = useI18n()
  const { accent, theme, hairline } = useGlassColors()
  const [users, setUsers] = useState<AccountUser[] | null>(null)
  const [editor, setEditor] = useState<AccountUser | 'new' | null>(null)
  const [pending, setPending] = useState(false)
  const disabled = pending || busy

  const refresh = async(change?: () => Promise<unknown>) => {
    setPending(true)
    try {
      if (change) {
        await change()
        setEditor(null)
      }
      setUsers(await listUsers())
    } catch (error) {
      toast((error as Error).message, 'long')
    } finally {
      setPending(false)
    }
  }
  const remove = async(user: AccountUser) => {
    if (await confirmDialog({
      message: t('setting_sync_delete_hint', { name: user.username }),
      confirmButtonText: t('setting_sync_delete'),
    })) await refresh(async() => deleteUser(user.id))
  }
  if (!users) {
    return <Button disabled={disabled} onPress={() => { void refresh() }}>{pending ? t('loading') : t('setting_sync_users')}</Button>
  }

  return (
    <View style={[styles.panel, { borderColor: hairline }]}>
      <View style={styles.row}>
        <Text style={styles.title}>{t('setting_sync_users')}</Text>
        <SpringPressable accessibilityRole="button" disabled={disabled} contentStyle={styles.action} onPress={() => {
          setEditor(null)
          setUsers(null)
        }}>
          <Text size={14} color={accent}>{t('library_less')}</Text>
        </SpringPressable>
      </View>
      {editor ? (
        <View style={styles.form}>
          <Text>{editor == 'new' ? t('setting_sync_create') : t('setting_sync_edit_name', { name: editor.username })}</Text>
          <Text size={13} color={theme['c-650']}>{t('setting_sync_user_hint')}</Text>
          <AccountForm initialName={editor == 'new' ? undefined : editor.username} busy={disabled}
            onCancel={() => { setEditor(null) }} onSubmit={(username, password) => {
              void refresh(async() => editor == 'new'
                ? createUser(username, password)
                : updateUser(editor.id, password ? { username, password } : { username }))
            }} />
        </View>
      ) : (
        <>
          <View style={styles.row}>
            <Button disabled={disabled} onPress={() => { setEditor('new') }}>{t('setting_sync_create')}</Button>
          </View>
          {users.map(user => (
            <View key={user.id} style={[styles.user, { borderColor: hairline }]}>
              <Text>{user.username}{!user.enabled && <Text size={13} color={theme['c-650']}> · {t('setting_sync_disabled')}</Text>}</Text>
              {!user.isAdmin && (
                <View style={styles.row}>
                  <SpringPressable accessibilityRole="button" disabled={disabled} contentStyle={styles.action} onPress={() => { setEditor(user) }}>
                    <Text size={14} color={accent}>{t('setting_sync_edit')}</Text>
                  </SpringPressable>
                  <SpringPressable accessibilityRole="button" disabled={disabled} contentStyle={styles.action}
                    onPress={() => { void refresh(async() => updateUser(user.id, { enabled: !user.enabled })) }}>
                    <Text size={14} color={accent}>{t(user.enabled ? 'setting_sync_disable' : 'setting_sync_activate')}</Text>
                  </SpringPressable>
                  <SpringPressable accessibilityRole="button" disabled={disabled} contentStyle={styles.action} onPress={() => { void remove(user) }}>
                    <Text size={14} color={theme.isDark ? '#FF7986' : '#BC2637'}>{t('setting_sync_delete')}</Text>
                  </SpringPressable>
                </View>
              )}
            </View>
          ))}
        </>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  panel: { width: '100%', borderTopWidth: StyleSheet.hairlineWidth, gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: 16 },
  title: { flex: 1, fontWeight: '600' },
  action: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  form: { gap: 8 },
  user: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 10 },
})
