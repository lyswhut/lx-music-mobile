import { useState } from 'react'
import { Keyboard, StyleSheet, View } from 'react-native'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { useGlassColors } from '@/components/common/Glass'
import Input from '@/components/common/Input'
import { useI18n } from '@/lang'

interface Props {
  busy: boolean
  initialName?: string
  onCancel?: () => void
  onSubmit: (username: string, password: string) => void
}

export default ({ busy, initialName, onCancel, onSubmit }: Props) => {
  const t = useI18n()
  const { surface, accent, primaryText } = useGlassColors()
  const [username, setUsername] = useState(initialName ?? '')
  const [password, setPassword] = useState('')
  const name = username.trim()
  const disabled = busy || !name || (!password && (!initialName || name == initialName))
  const submit = () => {
    if (disabled) return
    Keyboard.dismiss()
    onSubmit(name, password)
  }
  const label = onCancel ? t('metadata_edit_modal_confirm') : t('setting_sync_login')
  const inputStyle = [styles.input, { backgroundColor: surface }]

  return (
    <View style={styles.form}>
      <Input style={inputStyle} editable={!busy} autoCorrect={false} value={username} onChangeText={setUsername}
        accessibilityLabel={t('setting_sync_username')} placeholder={t('setting_sync_username')} />
      <Input style={inputStyle} editable={!busy} autoCorrect={false} secureTextEntry value={password} onChangeText={setPassword}
        accessibilityLabel={t('setting_sync_password')} placeholder={t(initialName ? 'setting_sync_keep_password' : 'setting_sync_password')}
        returnKeyType="done" onSubmitEditing={submit} />
      <View style={styles.actions}>
        {onCancel && <Button style={[styles.button, { backgroundColor: surface }]} disabled={busy} onPress={onCancel}>
          <Text>{t('cancel')}</Text>
        </Button>}
        <Button style={[styles.button, { backgroundColor: accent }]} disabled={disabled} onPress={submit}>
          <Text color={primaryText}>{busy ? t('loading') : label}</Text>
        </Button>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  form: { gap: 10, maxWidth: 440 },
  actions: { flexDirection: 'row', gap: 10 },
  button: { flex: 1, minHeight: 46, borderRadius: 24, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 46, borderRadius: 12, paddingHorizontal: 14 },
})
