import { createContext, memo, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type ComponentType, type ReactNode } from 'react'
import { Animated, Easing, Image, Keyboard, KeyboardAvoidingView, Platform, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { HOME_TABS, homeTabId, type HomeTab, type NAV_ID_Type } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { navigations } from '@/navigation'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'
import { useTheme } from '@/store/theme/hook'
import { useHorizontalMode, useKeyboard, useLayout } from '@/utils/hooks'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useSafeAreaInsets } from '@/utils/windowSizeTools'
import { useI18n } from '@/lang'
import AppIcon from './common/AppIcon'
import Glass, { Backdrop } from './common/Glass'
import GlassTabs from './common/GlassTabs'
import SpringPressable from './common/SpringPressable'
import PlayerBar from './player/PlayerBar'

const ios = Platform.OS == 'ios'
export const dockWidth = { width: ios ? '92%' : '83.5%', maxWidth: 480, alignSelf: 'center' } as const
const DockInset = createContext(0)
export const useDockInset = () => useContext(DockInset)

export interface RailProps {
  active: NAV_ID_Type
  navigate: (id: HomeTab) => void
}
export const HomeDockLayout = createContext<{ Rail: ComponentType<RailProps> | null, overlay: ReactNode } | null>(null)

// PlayerBar adds 16dp per side on landscape home screens. Keep the visible island at the dock width.
export const railPlayerStyle = { marginHorizontal: -16 } as const
export const railDockWidth = { width: '92%', maxWidth: 540 } as const

// The search page owns the input and its callbacks, even when displayed outside the pager.
interface Field {
  picker: ReactNode
  children: ReactNode
  suggesting: boolean
}

export const SearchDock = createContext<{
  origin: NAV_ID_Type
  ready: boolean
  setField: (field: Field | null) => void
  tipInset: number
  exit: () => void
} | null>(null)

export const DockField = ({ children, picker, suggesting }: Field) => {
  const { setField } = useContext(SearchDock)!
  useLayoutEffect(() => { setField({ children, picker, suggesting }) }, [children, picker, suggesting, setField])
  useLayoutEffect(() => () => { setField(null) }, [setField])
  return null
}

interface Props {
  children: ReactNode
  searchPage?: ReactNode
  onNavigate?: (id: HomeTab) => void
}

export default memo(({ children, searchPage, onNavigate }: Props) => {
  const layout = useContext(HomeDockLayout)
  const Rail = layout?.Rail
  const active = useNavActiveId()
  const t = useI18n()
  const theme = useTheme()
  const borderColor = theme['c-border-background']
  const shadow = theme.isDark ? styles.darkShadow : styles.lightShadow
  const { keyboardShown } = useKeyboard()
  const insets = useSafeAreaInsets()
  const bottom = keyboardShown ? 0 : insets.bottom
  const landscape = useHorizontalMode()
  const { width, onLayout } = useLayout()
  const [height, setHeight] = useState(0)
  const [field, setField] = useState<Field | null>(null)
  const [playerHeight, setPlayerHeight] = useState(0)
  const [slot, setSlot] = useState(0)
  const previous = useRef<NAV_ID_Type>('nav_today')
  const songlist = useRef<ListInfoItem>()
  const searching = !onNavigate && active == 'nav_search'
  const origin = active == 'nav_search' ? previous.current : active
  const statusHeight = useStatusbarHeight()
  const reduced = useReducedMotion()
  const progress = useRef(new Animated.Value(searching ? 1 : 0)).current
  const page = useRef(new Animated.Value(searching ? 1 : 0)).current
  const wasSearching = useRef(searching)
  const [phase, setPhase] = useState<'idle' | 'moving' | 'open' | 'closed'>(searching ? 'open' : 'idle')

  // On first open, wait for the search settings and input to mount before sliding them in.
  const preparing = searching && field == null
  useLayoutEffect(() => {
    if (preparing) return
    const changed = searching != wasSearching.current
    wasSearching.current = searching
    const destination = searching ? 'open' : 'closed'
    const toValue = searching ? 1 : 0
    if (!changed || reduced) {
      progress.setValue(toValue)
      page.setValue(toValue)
      setPhase(previous => !searching && previous == 'idle' ? 'idle' : destination)
      return
    }
    setPhase('moving')
    const animation = Animated.parallel([
      Animated.timing(page, {
        toValue, duration: 300, easing: Easing.bezier(0.32, 0.08, 0.22, 1), useNativeDriver: true,
      }),
      Animated.timing(progress, {
        toValue, duration: searching ? 330 : 300, easing: Easing.linear, useNativeDriver: true,
      }),
    ])
    animation.start(({ finished }) => { if (finished) setPhase(destination) })
    return () => { animation.stop() }
  }, [searching, preparing, reduced, page, progress])
  const showField = searching || phase == 'moving' || phase == 'open'
  const showTabs = !searching || phase != 'open'
  const ready = phase == 'open' && field != null
  // Keep the native animation graph intact while the controlled search field updates.
  const motion = useMemo(() => {
    const interpolate = (from: number, to: number, start = 0, end = 1) => progress.interpolate({
      inputRange: [start, end], outputRange: [from, to], extrapolate: 'clamp',
    })
    const radius = page.interpolate({ inputRange: [0, 0.75, 1], outputRange: [22, 18, 0] })
    const travel = Math.max(0, slot + 10 - 48 - 8 - 48)
    // Reveal a full-size field through a rounded mask. Only its leading edge moves.
    const slide = progress.interpolate({
      inputRange: [0.2, 0.36, 0.52, 0.68, 0.84, 1],
      outputRange: [1, 0.7, 0.32, 0.12, 0.025, 0].map(value => value * travel),
      extrapolate: 'clamp',
    })
    return {
      content: {
        transform: [{ translateX: page.interpolate({ inputRange: [0, 1], outputRange: [0, -width * 0.15] }) }],
      },
      page: {
        borderTopLeftRadius: radius,
        borderBottomLeftRadius: radius,
        transform: [{ translateX: page.interpolate({ inputRange: [0, 1], outputRange: [width, 0] }) }],
      },
      tabs: { opacity: interpolate(1, 0, 0.34, 0.55) },
      mask: { elevation: interpolate(0, 4, 0.86, 1) },
      picker: {
        opacity: interpolate(0, 1, 0.35, 0.65),
        transform: [{ scale: progress.interpolate({ inputRange: [0, 0.35, 0.72, 1], outputRange: [0.58, 0.58, 1.07, 1] }) }],
      },
      field: { opacity: interpolate(0, 1, 0.23, 0.51), transform: [{ translateX: slide }] },
      button: { transform: [{ translateX: interpolate(0, 5) }, { scale: interpolate(1, 48 / 58) }] },
      icon: { opacity: interpolate(1, 0, 0, 0.4), transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '90deg'] }) }] },
      close: { opacity: interpolate(0, 1, 0.44, 0.8), transform: [{ rotate: progress.interpolate({ inputRange: [0, 1], outputRange: ['-90deg', '0deg'] }) }] },
    }
  }, [progress, page, slot, width])

  useEffect(() => {
    if (onNavigate) return
    // Native songlist screens are popped before returning to the home pager.
    const remember = (info: ListInfoItem) => { songlist.current = info }
    global.app_event.on('searchFromSonglist', remember)
    return () => { global.app_event.off('searchFromSonglist', remember) }
  }, [onNavigate])
  useLayoutEffect(() => {
    if (active == 'nav_search') return
    previous.current = active
    songlist.current = undefined
  }, [active])
  const dock = useMemo(() => ({
    origin,
    ready,
    setField,
    tipInset: height - playerHeight,
    exit: () => {
      Keyboard.dismiss()
      const info = songlist.current
      setNavActiveId(previous.current)
      if (info) navigations.pushSonglistDetailScreen(commonState.componentIds.home!, info)
    },
  }), [origin, ready, height, playerHeight])
  const navigate = useCallback((id: HomeTab) => {
    if (!searching && id === homeTabId(origin)) {
      haptic.tick()
      global.app_event.scrollToTopOrRefresh(id)
    }
    if (searching) Keyboard.dismiss()
    setNavActiveId(id)
    onNavigate?.(id)
  }, [onNavigate, origin, searching])
  const tabs = useMemo(() => (
    <GlassTabs dock collapse={progress} items={HOME_TABS.map(tab => ({ ...tab, label: t(tab.id) }))}
      value={homeTabId(origin)} onChange={navigate} />
  ), [navigate, origin, t, progress])

  return (
    <KeyboardAvoidingView style={[styles.frame, { paddingLeft: insets.left, paddingRight: insets.right }]} behavior={Platform.OS == 'ios' ? 'height' : undefined}>
      {Rail && <Rail active={active} navigate={navigate} />}
      <View style={styles.pane} onLayout={onLayout}>
        <DockInset.Provider value={height}>
          <Backdrop style={styles.content}>
            <SearchDock.Provider value={dock}>
              <Animated.View
                pointerEvents={searching ? 'none' : 'auto'}
                importantForAccessibility={searching ? 'no-hide-descendants' : 'auto'}
                renderToHardwareTextureAndroid={phase == 'moving'}
                style={[styles.content, motion.content]}
              >
                {children}
              </Animated.View>
              {searchPage && (searching || phase != 'idle') && (
                <Animated.View
                  pointerEvents={searching ? 'auto' : 'none'}
                  importantForAccessibility={searching ? 'auto' : 'no-hide-descendants'}
                  renderToHardwareTextureAndroid={phase == 'moving'}
                  style={[styles.page, !showField && styles.hidden, { paddingTop: statusHeight, backgroundColor: theme['c-content-background'] }, motion.page]}
                >
                  {searchPage}
                </Animated.View>
              )}
            </SearchDock.Provider>
          </Backdrop>
          {layout?.overlay}
        </DockInset.Provider>
        <View
          pointerEvents="box-none"
          style={[styles.overlay, { paddingBottom: ios ? Math.max(10, bottom) : bottom + 10 }]}
          onLayout={e => { setHeight(e.nativeEvent.layout.height) }}
        >
          <View pointerEvents="none" style={styles.shade}>
            <Image source={cardFadeImage} resizeMode="stretch"
              style={{ width: '100%', height: '100%', tintColor: theme['c-content-background'] }} />
          </View>
          <View pointerEvents="box-none" style={[styles.dock, Rail && railDockWidth]}>
            <View pointerEvents="box-none" style={Rail && landscape && railPlayerStyle}
              onLayout={event => { setPlayerHeight(event.nativeEvent.layout.height) }}>
              <PlayerBar isHome={!onNavigate} live keepVisible={!!Rail || showField} hidden={searching && field?.suggesting} />
            </View>
            {(showField || (!Rail && !keyboardShown)) && (
              <View style={styles.row} pointerEvents="box-none">
                <View style={styles.slot} pointerEvents="box-none" onLayout={event => { setSlot(event.nativeEvent.layout.width) }}>
                  <Animated.View
                    pointerEvents={searching ? 'none' : 'auto'}
                    importantForAccessibility={searching ? 'no-hide-descendants' : 'auto'}
                    style={[styles.group, !showTabs && styles.hidden, motion.tabs]}
                  >
                    {!Rail && tabs}
                  </Animated.View>
                  <Animated.View
                    pointerEvents={searching ? 'auto' : 'none'}
                    importantForAccessibility={searching ? 'auto' : 'no-hide-descendants'}
                    style={[styles.group, styles.searchGroup, !showField && styles.hidden]}
                  >
                    <Animated.View style={motion.picker}>{field?.picker}</Animated.View>
                    <Animated.View style={[styles.mask, shadow, motion.mask]}>
                      <Animated.View style={[styles.content, motion.field]}>
                        {field?.children}
                        <View pointerEvents="none" style={[styles.rim, { borderColor, borderRadius: 24 }]} />
                      </Animated.View>
                    </Animated.View>
                  </Animated.View>
                </View>
                <Animated.View style={motion.button}>
                  <SpringPressable
                    accessibilityRole="button"
                    accessibilityLabel={searching ? t('close') : t('nav_search')}
                    onPress={searching ? dock.exit : () => { navigate('nav_search') }}
                    contentStyle={[styles.circle, shadow]}
                  >
                    <Glass radius={29} live />
                    <View pointerEvents="none" style={[styles.rim, { borderColor, borderRadius: 29 }]} />
                    <Animated.View style={motion.icon}>
                      <AppIcon name="search" size={28} />
                    </Animated.View>
                    <Animated.View style={[styles.close, motion.close]}>
                      <AppIcon name="close" size={30} />
                    </Animated.View>
                  </SpringPressable>
                </Animated.View>
              </View>
            )}
          </View>
        </View>
      </View>
    </KeyboardAvoidingView>
  )
})

const styles = StyleSheet.create({
  frame: { flex: 1, flexDirection: 'row' },
  pane: { flex: 1, overflow: 'hidden' },
  content: { flex: 1 },
  page: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  shade: { ...StyleSheet.absoluteFillObject, top: -32, opacity: ios ? 1 : 0.82 },
  overlay: { position: 'absolute', left: 0, bottom: 0, right: 0, zIndex: 4 },
  dock: dockWidth,
  hidden: { display: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  slot: { flex: 1, height: 58 },
  mask: { flex: 1, height: 48, borderRadius: 24, overflow: 'hidden', backgroundColor: '#ffffff01' },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: StyleSheet.hairlineWidth },
  lightShadow: { shadowColor: '#343442', shadowOpacity: 0.16 },
  darkShadow: { shadowColor: '#000000', shadowOpacity: 0.28 },
  group: { ...StyleSheet.absoluteFillObject, flexDirection: 'row', alignItems: 'center', gap: 8 },
  searchGroup: { right: -10 },
  close: { position: 'absolute' },
  circle: {
    width: 58,
    height: 58,
    borderRadius: 29,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff01',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 10,
  },
})
