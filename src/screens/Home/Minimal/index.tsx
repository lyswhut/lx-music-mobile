import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Animated, BackHandler, Image, Keyboard, KeyboardAvoidingView, Platform, SafeAreaView, ScrollView, StyleSheet, useAnimatedValue, View } from 'react-native'
import { cardFadeImage, genresImage } from '@/resources/images'
import { railDockWidth, railPlayerStyle } from '@/components/BottomDock'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import GlassTabs from '@/components/common/GlassTabs'
import SpringPressable from '@/components/common/SpringPressable'
import StatusBar from '@/components/common/StatusBar'
import Text from '@/components/common/Text'
import PlayerBar from '@/components/player/PlayerBar'
import { setNavActiveId } from '@/core/common'
import { useI18n } from '@/lang'
import { navigations, useNavigationComponentDidAppear, useNavigationComponentDidDisappear } from '@/navigation'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'
import { createTimingConfig } from '@/theme/motion'
import { haptic } from '@/utils/haptics'
import { useHorizontalMode } from '@/utils/hooks'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { useSafeAreaInsets } from '@/utils/windowSizeTools'
import Setting from '../Views/Setting'
import MinimalDiscover, { type MinimalPageRef } from './MinimalDiscover'
import MinimalFavorites from './MinimalFavorites'
import MinimalSearch from './MinimalSearch'

const routes = { discover: 'nav_today', favorites: 'nav_library', search: 'nav_search', settings: 'nav_setting' } as const
type Tab = 'discover' | 'favorites' | 'search'
const railItems = [
  { id: 'discover', icon: 'home', label: 'minimal_tab_discover' },
  { id: 'favorites', icon: 'heart', label: 'minimal_tab_favorites' },
  { id: 'search', icon: 'search', label: 'minimal_tab_search' },
  { id: 'settings', icon: 'settings', label: 'nav_setting' },
] as const

const openSettings = () => {
  Keyboard.dismiss()
  setNavActiveId(routes.settings)
}
const backHome = () => {
  Keyboard.dismiss()
  setNavActiveId(routes.discover)
}

const Settings = () => {
  const t = useI18n()
  const top = useStatusbarHeight()
  return (
    <View style={[styles.page, { paddingTop: top }]}>
      <View style={styles.header}>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('minimal_exit_settings')}
          onPress={backHome} contentStyle={styles.back} haptic>
          <Glass variant="chip" radius={22} live />
          <AppIcon name="back" size={23} />
        </SpringPressable>
        <Text accessibilityRole="header" size={24} style={styles.title}>{t('nav_setting')}</Text>
      </View>
      <Setting />
    </View>
  )
}

export default function MinimalHome({ componentId, children }: { componentId: string, children: ReactNode }) {
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const { isTablet } = useResponsive()
  const { left, right } = useSafeAreaInsets()
  const top = useStatusbarHeight()
  const active = useNavActiveId()
  const page = active == routes.settings ? 'settings' : active == routes.search ? 'search'
    : active == routes.favorites || active == 'nav_love' ? 'favorites' : 'discover'
  const searching = page == 'search'
  const settings = page == 'settings'
  const landscape = useHorizontalMode()
  const [visible, setVisible] = useState(true)
  useNavigationComponentDidAppear(componentId, useCallback(() => { setVisible(true) }, []))
  useNavigationComponentDidDisappear(componentId, useCallback(() => { setVisible(false) }, []))
  const previous = useRef<'discover' | 'favorites'>('discover')
  const songlist = useRef<ListInfoItem>()
  const discover = useRef<MinimalPageRef>(null)
  const favorites = useRef<MinimalPageRef>(null)
  const [dockHeight, setDockHeight] = useState(0)
  const bottomInset = dockHeight + 16
  const reduced = useReducedMotion()
  const enter = useAnimatedValue(1)

  useEffect(() => {
    // Switching on from the standard settings page should open the gallery.
    if (commonState.navActiveId == routes.settings) backHome()
    const remember = (info: ListInfoItem) => { songlist.current = info }
    global.app_event.on('searchFromSonglist', remember)
    return () => { global.app_event.off('searchFromSonglist', remember) }
  }, [])

  useEffect(() => {
    // The daily feed and system shortcuts use the actual home navigation ID.
    if (page == 'discover' && active != routes.discover) setNavActiveId(routes.discover)
  }, [active, page])

  useLayoutEffect(() => {
    if (page == 'discover' || page == 'favorites') previous.current = page
    if (page != 'search') songlist.current = undefined
    if (reduced) {
      enter.setValue(1)
      return
    }
    enter.setValue(0)
    const animation = Animated.timing(enter, { ...createTimingConfig('fast', false, 'decelerate'), toValue: 1, isInteraction: false })
    animation.start()
    return () => { animation.stop() }
  }, [enter, page, reduced])

  useEffect(() => {
    if (!visible || (page != 'search' && page != 'settings')) return
    // Setting registers its own root handler again on rotation. Keep the gallery's parent route first.
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      if (Object.keys(commonState.componentIds).length != 1) return false
      backHome()
      return true
    })
    return () => { back.remove() }
  }, [visible, page, landscape])

  const navigate = (tab: Tab) => {
    if (tab == page) {
      haptic.tick()
      const list = tab == 'discover' ? discover : favorites
      list.current?.scrollToTop()
      return
    }
    Keyboard.dismiss()
    setNavActiveId(routes[tab])
  }
  const toggleSearch = () => {
    haptic.tick()
    const info = songlist.current
    navigate(searching ? previous.current : 'search')
    if (searching && info) navigations.pushSonglistDetailScreen(componentId, info)
  }

  return (
    <KeyboardAvoidingView style={[styles.frame, { paddingLeft: left, paddingRight: right }]} behavior={Platform.OS == 'ios' ? 'height' : undefined}>
      <StatusBar />
      {isTablet && (
        <ScrollView style={[styles.rail, { marginTop: top + 12 }]} contentContainerStyle={styles.tabs}
          accessibilityRole="tablist" keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <Backdrop pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={genresImage} resizeMode="cover" blurRadius={22} style={styles.tint} />
          </Backdrop>
          <Glass radius={32} variant="dock" live />
          {railItems.map(({ id, icon, label }) => {
            const selected = page == id
            const color = selected ? accent : theme['c-font']
            const open = id == 'settings' ? openSettings : id == 'search' ? toggleSearch : () => { navigate(id) }
            return (
              <SpringPressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} onPress={open}
                accessibilityLabel={t(id == 'search' && selected ? 'close' : label)}
                haptic={id != 'search' && !selected} style={id == 'settings' && styles.settingsTab}
                contentStyle={[styles.tab, selected && { backgroundColor: theme['c-primary-alpha-800'] }]}>
                <AppIcon name={icon} filled={selected} color={color} size={24} />
                <Text numberOfLines={1} adjustsFontSizeToFit maxFontSizeMultiplier={1.2} size={12} color={color} style={styles.label}>{t(label)}</Text>
              </SpringPressable>
            )
          })}
        </ScrollView>
      )}
      <View style={styles.page}>
        <Backdrop style={styles.page}>
          <Animated.View style={[styles.gallery, {
            opacity: enter,
            transform: [{ translateY: enter.interpolate({ inputRange: [0, 1], outputRange: [9, 0] }) }],
          }]}>
            <View style={page == 'discover' ? styles.page : styles.hidden}>
              <MinimalDiscover ref={discover} onSettings={openSettings} bottomInset={bottomInset} />
            </View>
            {(page == 'favorites' || (searching && previous.current == 'favorites')) && (
              <View style={searching ? styles.hidden : styles.page}>
                <MinimalFavorites ref={favorites} onSettings={openSettings} bottomInset={bottomInset} />
              </View>
            )}
            {searching && <MinimalSearch bottomInset={bottomInset} />}
            {settings && <Settings />}
          </Animated.View>
        </Backdrop>
        <View pointerEvents="box-none" style={[StyleSheet.absoluteFill, { bottom: settings ? 0 : dockHeight }]}>{children}</View>
        <SafeAreaView pointerEvents="box-none" style={[styles.overlay, settings && styles.hidden]}
          onLayout={({ nativeEvent }) => { setDockHeight(nativeEvent.layout.height) }}>
          <View pointerEvents="none" style={styles.shade}>
            <Image source={cardFadeImage} resizeMode="stretch"
              style={{ width: '100%', height: '100%', tintColor: theme['c-content-background'] }} />
          </View>
          <View pointerEvents="box-none" style={[styles.dock, isTablet ? railDockWidth : styles.phoneDock]}>
            <View pointerEvents="box-none" style={isTablet && landscape && railPlayerStyle}>
              <PlayerBar isHome live keepVisible={isTablet} />
            </View>
            {!isTablet && <View style={[styles.controls, landscape && styles.landscape]}>
              <GlassTabs<Tab> dock value={settings ? previous.current : page} onChange={navigate} items={[
                { id: 'discover', label: t('minimal_tab_discover'), appIcon: 'home' },
                { id: 'favorites', label: t('minimal_tab_favorites'), appIcon: 'heart' },
              ]} />
              <SpringPressable accessibilityRole="button" accessibilityLabel={t(searching ? 'close' : 'minimal_tab_search')}
                onPress={toggleSearch} contentStyle={styles.circle}>
                <Glass radius={29} variant="dock" live />
                <AppIcon name={searching ? 'close' : 'search'} size={26} color={searching ? accent : theme['c-font']} />
              </SpringPressable>
            </View>}
          </View>
        </SafeAreaView>
      </View>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  frame: { flex: 1, flexDirection: 'row' },
  rail: {
    flexGrow: 0,
    flexShrink: 0,
    width: 76,
    margin: 12,
    borderRadius: 32,
    backgroundColor: '#ffffff01',
    elevation: 4,
    shadowColor: '#343442',
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 12,
    shadowOpacity: 0.12,
  },
  tabs: { flexGrow: 1, padding: 6, gap: 6 },
  tint: { width: '100%', height: '100%', borderRadius: 32, opacity: 0.08 },
  tab: { minHeight: 64, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 4 },
  label: { fontWeight: '600', includeFontPadding: false },
  settingsTab: { marginTop: 'auto' },
  gallery: { flex: 1, width: '100%', maxWidth: 1120, alignSelf: 'center' },
  page: { flex: 1 },
  hidden: { display: 'none' },
  header: { paddingHorizontal: 20, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 14 },
  title: { fontWeight: '700', letterSpacing: -0.5 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  overlay: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  shade: { ...StyleSheet.absoluteFillObject, top: -28, opacity: 0.8 },
  dock: { alignSelf: 'center', paddingBottom: 12 },
  phoneDock: { width: '100%', maxWidth: 460, paddingHorizontal: 24 },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  landscape: { marginHorizontal: 16 },
  circle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff01',
    elevation: 4,
    shadowColor: '#343442',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
})
