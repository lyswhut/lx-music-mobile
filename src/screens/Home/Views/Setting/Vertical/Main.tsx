import { useCallback, useLayoutEffect, useRef, useState } from 'react'
import { Animated, Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import { useDockInset } from '@/components/BottomDock'
import { useGlassColors } from '@/components/common/Glass'
import { MOTION_SPRING } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { ShowSectionTitles } from '../components/Section'
import { SettingDetail } from '../Main'
import { type SettingTarget } from './sections'
import Header from './Header'
import NavList from './NavList'

const firstTarget: SettingTarget = { id: 'basic' }

const Detail = ({ target, onBack }: { target: SettingTarget, onBack?: () => void }) => {
  const inset = useDockInset()
  return (
    <>
      <Header target={target} onBack={onBack} />
      <ScrollView keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: inset + 24 }}>
        <ShowSectionTitles.Provider value={target.id == 'sync'}>
          <SettingDetail {...target} />
        </ShowSectionTitles.Provider>
      </ScrollView>
    </>
  )
}

export default () => {
  const { isTablet } = useResponsive()
  const { hairline } = useGlassColors()
  const reduced = useReducedMotion()
  const motion = useRef(new Animated.Value(1)).current
  const [selected, setSelected] = useState<SettingTarget | undefined>(() =>
    global.lx.settingActiveId == 'sync' ? { id: 'sync' } : undefined)
  const target = isTablet ? selected ?? firstTarget : selected

  useLayoutEffect(() => {
    motion.setValue(1)
  }, [isTablet, reduced, motion])

  const navigate = useCallback((next?: SettingTarget) => {
    setSelected(next)
    if (reduced) return
    motion.setValue(0)
    Animated.spring(motion, { ...MOTION_SPRING.snappy, toValue: 1, overshootClamping: true }).start()
  }, [motion, reduced])
  const back = useCallback(() => {
    Keyboard.dismiss()
    global.lx.settingActiveId = 'basic'
    navigate()
  }, [navigate])

  const transition = !reduced && {
    opacity: motion.interpolate({ inputRange: [0, 1], outputRange: [isTablet ? 0.55 : 0.25, 1] }),
    transform: [{ translateX: motion.interpolate({ inputRange: [0, 1], outputRange: [isTablet ? 10 : selected ? 44 : -28, 0] }) }],
  }
  return (
    <Animated.View style={isTablet ? styles.split : [styles.page, transition]}>
      <View style={isTablet ? [styles.sidebar, { borderRightColor: hairline }] : selected ? styles.hidden : styles.fill}>
        <NavList split={isTablet} active={isTablet ? target : undefined} onSelect={navigate} />
      </View>
      {target && (
        <Animated.View style={isTablet ? [styles.detail, transition] : styles.fill}>
          <Detail key={target.panel ?? target.id} target={target} onBack={isTablet ? undefined : back} />
        </Animated.View>
      )}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center', paddingHorizontal: 16 },
  split: { flex: 1, flexDirection: 'row' },
  sidebar: { width: 310, paddingHorizontal: 16, paddingTop: 6, borderRightWidth: StyleSheet.hairlineWidth },
  detail: { flex: 1, paddingHorizontal: 24 },
  fill: { flex: 1 },
  hidden: { display: 'none' },
})
