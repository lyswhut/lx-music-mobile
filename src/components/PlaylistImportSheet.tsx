import { memo, useState } from 'react'
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import Clipboard from '@react-native-clipboard/clipboard'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import Input from '@/components/common/Input'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { importExternalPlaylist, parsePlaylistLink } from '@/core/music/playlistImport'
import { useI18n } from '@/lang'
import { useUnmounted } from '@/utils/hooks'
import { toast } from '@/utils/tools'

interface Props {
  visible: boolean
  onClose: () => void
  onImported?: (result: { id: string, name: string, count: number }) => void
}

const pasteLabels = { zh_cn: '从剪贴板粘贴', zh_tw: '從剪貼簿貼上', en_us: 'Paste from Clipboard' }

const ImportForm = ({ onClose, onImported }: Props) => {
  const t = useI18n()
  const { theme, primaryText, surface, divider } = useGlassColors()
  const accent = theme['c-primary-dark-500']
  const unmounted = useUnmounted()
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<'playlist_import_invalid' | 'playlist_import_failed'>()
  const text = input.trim()
  const parsed = parsePlaylistLink(text)
  const disabled = loading || !text
  const pasteLabel = pasteLabels[global.i18n.locale]
  const action = t(loading ? 'playlist_import_parsing' : 'playlist_import_action')
  const change = (value: string) => {
    setInput(value)
    setError(undefined)
  }
  const paste = async() => {
    try {
      const value = await Clipboard.getString()
      if (value.trim()) change(value)
      else setError('playlist_import_invalid')
    } catch {
      setError('playlist_import_failed')
    }
  }
  const submit = async() => {
    Keyboard.dismiss()
    setLoading(true)
    setError(undefined)
    let result
    try {
      // Short share links are resolved asynchronously by the importer.
      result = await importExternalPlaylist(text)
    } catch (error) {
      setError(error instanceof Error && error.message == 'playlist_import_invalid' ? 'playlist_import_invalid' : 'playlist_import_failed')
      setLoading(false)
      return
    }
    toast(t('playlist_import_success', { name: result.name, count: result.count }))
    if (unmounted.current) return
    onClose()
    onImported?.(result)
  }

  return (
    <GlassSheet title={t('playlist_import_title')} onClose={onClose}>
      <ScrollView keyboardShouldPersistTaps="handled" style={styles.scroll} contentContainerStyle={styles.content}>
        <View style={[styles.field, { backgroundColor: surface, borderColor: divider }]}>
          <Input multiline size={16} value={input} onChangeText={change} editable={!loading} autoCorrect={false}
            accessibilityLabel={t('playlist_import_placeholder')} placeholder={t('playlist_import_placeholder')}
            placeholderTextColor={theme['c-650']} style={styles.input} />
          <View style={[styles.tools, { borderTopColor: divider }]}>
            <SpringPressable accessibilityRole="button" accessibilityLabel={pasteLabel} disabled={loading}
              accessibilityState={{ disabled: loading }} contentStyle={styles.tool} onPress={paste}>
              <AppIcon name="copy" size={18} color={theme['c-primary-dark-600']} />
              <Text size={14} style={styles.label} color={theme['c-primary-dark-600']}>{pasteLabel}</Text>
            </SpringPressable>
            {!!input && <SpringPressable accessibilityRole="button" accessibilityLabel={t('recent_clear')} disabled={loading}
              accessibilityState={{ disabled: loading }} contentStyle={styles.tool} onPress={() => { change('') }}>
              <MaterialIcons name="close" size={18} color={theme['c-750']} />
              <Text size={14} color={theme['c-750']}>{t('recent_clear')}</Text>
            </SpringPressable>}
          </View>
        </View>
        {error
          ? <Text accessibilityRole="alert" accessibilityLiveRegion="polite" color={theme.isDark ? '#ff9a98' : '#b52b31'} size={14}>{t(error)}</Text>
          : parsed && <Text color={theme['c-700']} size={14} style={styles.source}>{t(`source_${parsed.source}`)} · {parsed.id}</Text>}
        <SpringPressable accessibilityRole="button" accessibilityLabel={action} accessibilityLiveRegion="polite"
          disabled={disabled} accessibilityState={{ disabled, busy: loading }} onPress={submit}
          style={{ opacity: text ? 1 : 0.48 }} contentStyle={[styles.submit, { backgroundColor: accent }]}>
          {loading && <ActivityIndicator color={primaryText} size="small" />}
          <Text color={primaryText} size={16} style={styles.label}>{action}</Text>
        </SpringPressable>
      </ScrollView>
    </GlassSheet>
  )
}

export default memo((props: Props) => props.visible ? <ImportForm {...props} /> : null)

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  content: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 20, gap: 14 },
  field: { borderRadius: 18, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 14 },
  input: { height: 104, paddingHorizontal: 0, paddingVertical: 12, textAlignVertical: 'top' },
  tools: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', borderTopWidth: StyleSheet.hairlineWidth },
  tool: { flexDirection: 'row', gap: 5, alignItems: 'center', minHeight: 46 },
  label: { fontWeight: '600', flexShrink: 1 },
  source: { fontVariant: ['tabular-nums'] },
  submit: { minHeight: 48, borderRadius: 24, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 16 },
})
