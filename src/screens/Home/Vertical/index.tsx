import { type ReactNode } from 'react'
import { Image, Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import { genresImage } from '@/resources/images'
import { HomeDockLayout, type RailProps } from '@/components/BottomDock'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { HOME_TABS, homeTabId, LIST_IDS } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { setActiveList } from '@/core/list'
import { useI18n } from '@/lang'
import { useStatusbarHeight } from '@/store/common/hook'
import { useActiveListId } from '@/store/list/hook'
import { haptic } from '@/utils/haptics'
import { useResponsive } from '@/utils/responsive'
import Content from './Content'

const icons = {
  nav_today: 'home',
  nav_top: 'chart',
  nav_library: 'library',
  nav_search: 'search',
  nav_love: 'heart',
  nav_stats: 'equalizer',
  nav_setting: 'settings',
} as const
const tabs = [...HOME_TABS.map(tab => tab.id), 'nav_search'] as const
const shortcuts = ['nav_love', 'nav_stats', 'nav_setting'] as const

const NavigationRail = ({ active, navigate }: RailProps) => {
  const t = useI18n()
  const top = useStatusbarHeight()
  const { isTablet } = useResponsive()
  const { theme, accent, surface, divider } = useGlassColors()
  const listId = useActiveListId()
  const shortcut = active == 'nav_setting' || active == 'nav_stats' || (active == 'nav_love' && listId == LIST_IDS.LOVE)
  const current = isTablet && shortcut ? active : homeTabId(active)
  const item = (id: keyof typeof icons) => {
    const selected = current == id
    const color = selected ? accent : theme['c-font']
    const label = id == 'nav_love' ? global.i18n.locale == 'zh_cn' ? '我喜欢' : t('list_name_love') : t(id)
    const open = () => {
      if (id == 'nav_love' || id == 'nav_stats' || id == 'nav_setting') {
        Keyboard.dismiss()
        haptic.tick()
        if (id == 'nav_love') setActiveList(LIST_IDS.LOVE)
        setNavActiveId(id)
      } else {
        if (homeTabId(active) != id) haptic.tick()
        navigate(id)
      }
    }
    return (
      <SpringPressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} onPress={open}
        contentStyle={[isTablet ? styles.sidebarItem : styles.item, selected && { backgroundColor: isTablet ? theme['c-primary-alpha-800'] : surface }]}>
        <AppIcon name={icons[id]} size={isTablet ? 23 : 24} color={color} filled={selected} />
        <Text size={isTablet ? 16 : 11.5} numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} color={color}
          style={[styles.label, isTablet && styles.sidebarLabel]}>{label}</Text>
      </SpringPressable>
    )
  }

  return (
    <ScrollView style={[isTablet ? styles.sidebar : styles.rail, { marginTop: top + (isTablet ? 12 : 0) }]}
      contentContainerStyle={isTablet ? styles.stretch : styles.center}
      keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
      <View accessibilityRole="tablist" style={[styles.group, isTablet && styles.panel]}>
        <Backdrop pointerEvents="none" style={StyleSheet.absoluteFill}>
          <Image source={genresImage} resizeMode="cover" blurRadius={22} style={styles.tint} />
        </Backdrop>
        <Glass radius={isTablet ? 26 : 32} variant="dock" live />
        {isTablet && <View style={styles.brand}>
          <AppIcon name="wave" size={30} color={accent} />
          <Text size={25} numberOfLines={1} adjustsFontSizeToFit style={styles.brandName}>{t('app_name')}</Text>
        </View>}
        {tabs.map(item)}
        {isTablet && <>
          <View style={[styles.divider, { backgroundColor: divider }]} />
          {shortcuts.map(item)}
        </>}
      </View>
    </ScrollView>
  )
}

export default ({ wide, children }: { wide: boolean, children: ReactNode }) => (
  <HomeDockLayout.Provider value={{ Rail: wide ? NavigationRail : null, overlay: children }}>
    <Content />
  </HomeDockLayout.Provider>
)

const styles = StyleSheet.create({
  rail: { width: 84, flexGrow: 0, flexShrink: 0 },
  sidebar: {
    width: 196,
    margin: 12,
    flexGrow: 0,
    flexShrink: 0,
    borderRadius: 26,
    backgroundColor: '#ffffff01',
    elevation: 5,
    shadowColor: '#343442',
    shadowOpacity: 0.12,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  stretch: { flexGrow: 1 },
  center: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingVertical: 10 },
  group: { padding: 4, gap: 4, borderRadius: 32, overflow: 'hidden' },
  panel: { flexGrow: 1, padding: 10, gap: 6, borderRadius: 26 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 13, paddingTop: 13, paddingBottom: 22 },
  brandName: { flex: 1, fontWeight: '800', letterSpacing: -0.6 },
  divider: { height: StyleSheet.hairlineWidth, marginHorizontal: 14, marginVertical: 12 },
  tint: { width: '100%', height: '100%', opacity: 0.12 },
  item: { width: 60, minHeight: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', gap: 3 },
  sidebarItem: { flexDirection: 'row', alignItems: 'center', minHeight: 48, paddingHorizontal: 14, gap: 12, borderRadius: 24 },
  sidebarLabel: { flex: 1 },
  label: { fontWeight: '600', includeFontPadding: false },
})
