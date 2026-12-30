import { StyleSheet, TouchableOpacity } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { toast } from '@/utils/tools'
import { handlePlay } from './listAction'

export default ({ id }: { id: string }) => {
  const theme = useTheme()
  const t = useI18n()
  return (
    <TouchableOpacity style={[styles.play, { backgroundColor: theme['c-primary'] }]} accessibilityRole="button"
      onPress={() => { void handlePlay(id).catch(() => { toast(t('load_failed')) }) }}>
      <MaterialIcons name="play-arrow" size={18} color="#fff" />
      <Text color="#fff" size={13} style={styles.label}>{t('play_all')}</Text>
    </TouchableOpacity>
  )
}

const styles = StyleSheet.create({
  play: { flexDirection: 'row', alignItems: 'center', borderRadius: 18, paddingLeft: 9, paddingRight: 13, minHeight: 34 },
  label: { fontWeight: '600' },
})
