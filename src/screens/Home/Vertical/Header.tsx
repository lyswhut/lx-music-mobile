import { createContext, useContext } from 'react'
import { StyleSheet, View } from 'react-native'
import { SearchDock } from '@/components/BottomDock'
import LibraryActions from '../Views/LibraryActions'
import { SelectionBack } from '@/components/OnlineList/MultipleModeBar'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import StatusBar from '@/components/common/StatusBar'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { homeTabId, type NAV_ID_Type } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { useStatusbarHeight } from '@/store/common/hook'
import { useI18n } from '@/lang'
import { useResponsive } from '@/utils/responsive'

export const ImmersiveTodayContext = createContext(false)
export const HEADER_HEIGHT = 70
export const NESTED_HEADER_HEIGHT = 56

const HeaderBar = ({ id }: { id: NAV_ID_Type }) => {
  const selectionBack = useContext(SelectionBack)
  const { theme, accent, chipBg, hairline, specularTop } = useGlassColors()
  const t = useI18n()
  const statusBarHeight = useStatusbarHeight()
  const { gutter, isWide } = useResponsive()
  const nested = id != homeTabId(id)

  const action = [styles.action, { backgroundColor: chipBg, shadowColor: theme.isDark ? accent : '#343245' }]
  const rim = <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />

  return (
    <View style={[styles.header, {
      paddingTop: statusBarHeight,
      paddingHorizontal: gutter,
      minHeight: statusBarHeight + (nested ? NESTED_HEADER_HEIGHT : HEADER_HEIGHT),
      backgroundColor: theme['c-content-background'],
    }, nested && !isWide && styles.phoneNested]}>
      {nested && (
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={t('back')}
          scaleTo={0.88}
          contentStyle={action}
          onPress={() => {
            if (selectionBack?.current) selectionBack.current()
            else setNavActiveId('nav_library')
          }}
        >
          <Glass variant="chip" radius={22} />
          {rim}
          <AppIcon name="back" size={23} color={accent} />
        </SpringPressable>
      )}
      <Text accessibilityRole="header" numberOfLines={1} size={nested ? 23 : 34} style={[styles.title, nested && styles.nestedTitle]}>{t(id)}</Text>
      {id == 'nav_library' && <LibraryActions />}
    </View>
  )
}

export default () => {
  const { origin: id } = useContext(SearchDock)!
  return (
    <>
      <StatusBar />
      {id != 'nav_today' && <HeaderBar id={id} />}
    </>
  )
}

const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  phoneNested: { paddingLeft: 16 },
  title: { flex: 1, fontWeight: '800', letterSpacing: -1.05, includeFontPadding: false },
  nestedTitle: { fontWeight: '700', letterSpacing: -0.5 },
  action: {
    width: 44,
    height: 44,
    borderRadius: 22,
    elevation: 5,
    shadowOpacity: 0.14,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    alignItems: 'center',
    justifyContent: 'center',
  },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 22, borderWidth: 0.75 },
})
