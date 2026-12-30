import { memo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { HOME_TABS, homeTabId } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { useI18n } from '@/lang'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'

export default memo(() => {
  const t = useI18n()
  const tab = homeTabId(useNavActiveId())
  const top = useStatusbarHeight()
  const { accent, theme } = useGlassColors()

  return (
    <ScrollView style={[styles.column, { marginTop: top }]} contentContainerStyle={styles.rail}
      keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View style={styles.group}>
        <Glass radius={30} />
        {HOME_TABS.map(({ id, icon }) => {
          const selected = id == tab
          const ink = selected ? accent : theme['c-font']
          return (
            <SpringPressable key={id} accessibilityRole="tab" accessibilityState={{ selected }}
              onPress={() => { setNavActiveId(id) }}
              contentStyle={[styles.item, selected && { backgroundColor: theme.isDark ? '#ffffff20' : '#77778018' }]}>
              <MaterialIcons name={icon} size={23} color={ink} />
              <Text size={11.5} numberOfLines={1} color={ink} style={styles.label}>{t(id)}</Text>
            </SpringPressable>
          )
        })}
      </View>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('nav_search')} accessibilityState={{ selected: tab == 'nav_search' }}
        onPress={() => { setNavActiveId('nav_search') }} contentStyle={styles.item}>
        <Glass radius={26} />
        <MaterialIcons name="search" size={27} color={tab == 'nav_search' ? accent : theme['c-font']} />
      </SpringPressable>
    </ScrollView>
  )
})

const styles = StyleSheet.create({
  column: { flexGrow: 0, width: 78 },
  rail: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', gap: 10, paddingVertical: 9 },
  group: { padding: 4, gap: 2, borderRadius: 30 },
  item: { width: 52, height: 52, alignItems: 'center', justifyContent: 'center', borderRadius: 26 },
  label: { fontWeight: '600', includeFontPadding: false },
})
