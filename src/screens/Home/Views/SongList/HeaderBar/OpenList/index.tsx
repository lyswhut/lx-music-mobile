import { useRef, useState } from 'react'
import { ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import GlassSheet, { type GlassSheetType } from '@/components/common/GlassSheet'
import Input from '@/components/common/Input'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { type Source } from '@/store/songlist/state'
import { useTheme } from '@/store/theme/hook'

export default ({ source }: { source: Source }) => {
  const t = useI18n()
  const theme = useTheme()
  const sheet = useRef<GlassSheetType>(null)
  const [text, setText] = useState<string>()
  const pending = useRef('')
  const id = text?.trim()
  const open = () => {
    if (!id) return
    pending.current = id
    sheet.current?.dismiss()
  }
  const close = () => {
    setText(undefined)
    if (!pending.current) return
    navigations.pushSonglistDetailScreen(commonState.componentIds.home!, {
      play_count: undefined,
      id: pending.current,
      author: '',
      name: '',
      img: undefined,
      desc: undefined,
      source,
    })
    pending.current = ''
  }
  const backgroundColor = theme.isDark ? '#ffffff19' : '#79798c15'
  return (
    <>
      <TouchableOpacity style={[styles.button, { backgroundColor }]} accessibilityRole="button"
        accessibilityLabel={t('songlist_open_input_placeholder')} onPress={() => { setText('') }}>
        <MaterialIcons name="link" size={23} color={theme['c-font']} />
      </TouchableOpacity>
      {text != null && <GlassSheet ref={sheet} title={t('songlist_open') + ' · ' + t(`source_${source}`)} onClose={close}
        action={<TouchableOpacity accessibilityRole="button" disabled={!id} onPress={open}
          style={[styles.confirm, { backgroundColor: theme['c-primary'], opacity: id ? 1 : 0.5 }]}>
          <Text size={15} style={styles.label} color={theme['c-content-background']}>{t('confirm')}</Text>
        </TouchableOpacity>}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
          <View style={styles.row}>
            <Input autoFocus value={text} maxLength={500} onChangeText={setText} returnKeyType="go" onSubmitEditing={open}
              placeholder={t('songlist_open_input_placeholder')} placeholderTextColor={theme['c-600']}
              style={[styles.input, { backgroundColor }]} />
          </View>
          <Text size={14} color={theme['c-650']} style={styles.note}>{t('songlist_open_input_tip')}</Text>
        </ScrollView>
      </GlassSheet>}
    </>
  )
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  confirm: { minHeight: 38, borderRadius: 20, paddingHorizontal: 16, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '600' },
  content: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 20, gap: 14 },
  row: { height: 46, flexDirection: 'row' },
  input: { height: 46, paddingHorizontal: 16, borderRadius: 23 },
  note: { lineHeight: 21, marginHorizontal: 4 },
})
