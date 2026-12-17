import { useContext } from 'react'
import { SelectionBack } from '@/components/OnlineList/MultipleModeBar'
import { StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import SpringPressable from '@/components/common/SpringPressable'
import LibraryActions from '../Views/LibraryActions'
import Text from '@/components/common/Text'
import { homeTabId } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { useI18n } from '@/lang'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'
import { useTheme } from '@/store/theme/hook'

export default () => {
  const t = useI18n()
  const id = useNavActiveId()
  const headerBack = useContext(SelectionBack)
  const top = useStatusbarHeight()
  const theme = useTheme()
  if (id == 'nav_search') return <View style={{ height: top }} />
  return (
    <View style={[styles.header, { marginTop: top }]}>
      {homeTabId(id) != id && <SpringPressable accessibilityRole="button" accessibilityLabel={t('back')}
        contentStyle={styles.button} onPress={() => {
          if (headerBack?.current) headerBack.current()
          else setNavActiveId('nav_library')
        }}>
        <MaterialIcons name="chevron-left" size={27} color={theme['c-primary']} />
      </SpringPressable>}
      <Text numberOfLines={1} size={23} style={styles.title}>{t(id)}</Text>
      {id == 'nav_today' && <SpringPressable accessibilityRole="button" accessibilityLabel={t('home_refresh')}
        contentStyle={styles.button} onPress={() => { global.app_event.refreshHome() }}>
        <MaterialIcons name="refresh" size={22} color={theme['c-font']} />
      </SpringPressable>}
      {id == 'nav_library' && <LibraryActions />}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { minHeight: 50, gap: 8, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 },
  title: { flex: 1, fontWeight: '700' },
  button: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
