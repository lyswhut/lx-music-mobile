import { useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Input from '@/components/common/Input'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useGlassColors } from '@/components/common/Glass'

interface Props {
  saving: boolean
  isMove: boolean
  onSubmit: (name: string) => void
  onCancel: () => void
}

export default ({ saving, isMove, onSubmit, onCancel }: Props) => {
  const [text, setText] = useState('')
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const name = text.trim()
  const disabled = saving || !name
  const submit = () => { if (!disabled) onSubmit(name) }
  return (
    <ScrollView style={styles.form} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      <Input autoFocus maxLength={100} size={16} value={text} editable={!saving}
        placeholder={t('list_create_input_placeholder')} accessibilityLabel={t('list_create_input_placeholder')}
        placeholderTextColor={theme['c-650']} onChangeText={setText} returnKeyType="done" onSubmitEditing={submit}
        style={[styles.field, { backgroundColor: theme.isDark ? '#ffffff14' : '#ffffffdc' }]} />
      <View style={styles.actions}>
        <SpringPressable accessibilityRole="button" disabled={saving} contentStyle={styles.action} onPress={onCancel}>
          <Text size={15}>{t('cancel')}</Text>
        </SpringPressable>
        <SpringPressable accessibilityRole="button" disabled={disabled} accessibilityState={{ disabled }}
          contentStyle={[styles.action, { backgroundColor: disabled ? theme['c-150'] : accent }]} onPress={submit}>
          <Text size={15} style={styles.label} color={disabled ? theme['c-650'] : theme.isDark ? '#171719' : '#fff'}>
            {t(isMove ? 'list_sheet_create_move' : 'list_sheet_create_add')}
          </Text>
        </SpringPressable>
      </View>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  form: { flexGrow: 0, flexShrink: 1 },
  content: { padding: 18, gap: 16 },
  field: { height: 48, borderRadius: 14, paddingHorizontal: 14 },
  actions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'flex-end', gap: 8 },
  action: { minHeight: 44, paddingHorizontal: 18, borderRadius: 22, justifyContent: 'center', alignItems: 'center' },
  label: { fontWeight: '600' },
})
