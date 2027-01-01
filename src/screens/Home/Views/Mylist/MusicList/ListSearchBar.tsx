import { View, TouchableOpacity } from 'react-native'
import Text from '@/components/common/Text'
import Input from '@/components/common/Input'
import { Icon } from '@/components/common/Icon'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import { BorderWidths } from '@/theme'

export default ({ value, all, onChange, onToggle }: {
  value: string
  all: boolean
  onChange: (value: string) => void
  onToggle: () => void
}) => {
  const theme = useTheme()
  const t = useI18n()
  return (
    <View style={{ ...styles.row, borderBottomColor: theme['c-border-background'] }}>
      <Icon name="search-2" color={theme['c-font-label']} size={14} />
      <View style={styles.field}>
        <Input value={value} onChangeText={onChange} clearBtn={!!value} returnKeyType="search"
          placeholder={t('list_find_hint')} size={13} />
      </View>
      <TouchableOpacity accessibilityRole="button" onPress={onToggle} style={styles.scope}>
        <Text size={12} color={all ? theme['c-primary-font'] : theme['c-button-font']}>
          {t(all ? 'list_find_all' : 'list_find_current')} ▾
        </Text>
      </TouchableOpacity>
    </View>
  )
}

const styles = createStyle({
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, borderBottomWidth: BorderWidths.normal },
  field: { flex: 1, flexDirection: 'row' },
  scope: { paddingHorizontal: 12, minHeight: 36, justifyContent: 'center' },
})
