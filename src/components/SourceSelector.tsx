import { useMemo, useState } from 'react'
import { StyleSheet, TouchableOpacity } from 'react-native'
import Menu from '@/components/common/Menu'
import Glass from '@/components/common/Glass'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useTheme } from '@/store/theme/hook'

import Text from '@/components/common/Text'
import { useI18n } from '@/lang'

export const useSourceListI18n = <S extends LX.OnlineSource | 'all'>(list: readonly S[]) => {
  const t = useI18n()
  return useMemo(() => {
    return list.map(s => ({ label: t(`source_${s}`), action: s }))
  }, [list, t])
}

export function SourcePicker<S extends LX.OnlineSource | 'all'>({ sources, value, onChange, variant = 'pill' }: {
  sources: readonly S[]
  value: S
  onChange: (source: S) => void
  variant?: 'field' | 'dock' | 'pill'
}) {
  const theme = useTheme()
  const t = useI18n()
  const [open, setOpen] = useState(false)
  const names = useSourceListI18n(sources)
  const menus = names.map(({ action, label }) => ({
    action,
    label: action == 'all' ? t('search_all_sources') : label,
  }))
  const compact = variant == 'dock'
  const pill = variant == 'pill'
  const color = theme['c-font']
  const label = menus.find(item => item.action == value)!.label
  return (
    <>
      <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${t('play_detail_source')} ${label}`}
        hitSlop={{ top: 6, bottom: 6 }} onPress={() => { setOpen(true) }}
        style={compact ? styles.compact : [styles.picker, pill && styles.pill, { backgroundColor: theme.isDark ? '#ffffff19' : '#79798c15' }]}>
        {compact
          ? <>
              <Glass radius={24} variant="bar" live />
              <MaterialIcons name="grid-view" size={24} color={value == 'all' ? color : theme['c-primary']} />
            </>
          : <>
              <Text numberOfLines={1} color={color} size={pill ? 15 : 12} style={styles.label}>{label}</Text>
              <MaterialIcons name="keyboard-arrow-down" size={16} color={color} />
            </>}
      </TouchableOpacity>
      {open && <Menu title={t('play_detail_source')} menus={menus} activeId={value}
        onPress={item => { onChange(item.action) }} onHide={() => { setOpen(false) }} />}
    </>
  )
}

const styles = StyleSheet.create({
  compact: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff01',
    shadowColor: '#54545c',
    elevation: 4,
  },
  pill: { flex: 1, height: 44, borderRadius: 22, paddingHorizontal: 12 },
  picker: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 32, paddingLeft: 11, paddingRight: 7, borderRadius: 18, gap: 2 },
  label: { fontWeight: '500', flexShrink: 1 },
})
