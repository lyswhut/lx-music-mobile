import { memo, useLayoutEffect, useRef } from 'react'
import { Animated, View, StyleSheet, TouchableOpacity, useAnimatedValue } from 'react-native'
import { usePlayerMusicInfo } from '@/store/player/hook'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import Text from '@/components/common/Text'
import Image from '@/components/common/Image'
import SpringPressable, { type SpringPressableProps } from '@/components/common/SpringPressable'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useI18n } from '@/lang'
import { useStatusbarHeight } from '@/store/common/hook'
import { useTheme } from '@/store/theme/hook'
import { createTimingConfig } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import SettingPopup, { type SettingPopupType } from '../../components/SettingPopup'
import { usePlayerDrag, VerticalDrag } from '../../PlayerSheet'

export const thumbnail = { size: 48, left: 22, top: 2 }

export const useTrackTransition = (id: string | null) => {
  const previous = useRef(id)
  const fade = useAnimatedValue(1)
  const reduced = useReducedMotion()
  useLayoutEffect(() => {
    const changed = previous.current != id
    previous.current = id
    if (!changed || reduced) {
      fade.setValue(1)
      return
    }
    fade.setValue(0)
    const enter = Animated.timing(fade, { ...createTimingConfig('fast', reduced, 'decelerate'), toValue: 1, isInteraction: false })
    enter.start()
    return () => { enter.stop() }
  }, [fade, id, reduced])
  return { opacity: fade, transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [5, 0] }) }] }
}

export const TrackAction = ({ active, ...props }: SpringPressableProps & { active?: boolean }) => {
  const { theme, chipBg, chipBorder } = useGlassColors()
  return (
    <SpringPressable accessibilityRole="button" scaleTo={0.9} style={styles.hitArea}
      contentStyle={[styles.action, {
        backgroundColor: active ? theme['c-primary-alpha-900'] : chipBg,
        borderColor: active ? theme['c-primary-alpha-700'] : chipBorder,
      }]} {...props} />
  )
}

export default memo(({ back }: { back: () => void }) => {
  const drag = usePlayerDrag()
  const statusBarHeight = useStatusbarHeight()
  const theme = useTheme()
  const t = useI18n()

  return (
    <View {...drag} style={{ paddingTop: statusBarHeight + 2 }} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_header}>
      <SpringPressable
        accessibilityRole="button"
        scaleTo={0.92}
        contentStyle={styles.dismiss}
        onPress={back}
        accessibilityLabel={t('back')}
      >
        <View style={[styles.grabber, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.34)' : 'rgba(40,40,52,0.24)' }]} />
      </SpringPressable>
    </View>
  )
})

export const TrackHeader = memo(({ onCover }: { onCover?: () => void }) => {
  const drag = usePlayerDrag()
  const popup = useRef<SettingPopupType>(null)
  const timer = useRef<TimeoutExitEditModalType>(null)
  const timeInfo = useTimeInfo()
  const { id, name, singer, album, pic } = usePlayerMusicInfo()
  const transition = useTrackTransition(id)
  const theme = useTheme()
  const t = useI18n()
  return (
    <VerticalDrag {...drag} style={styles.track}>
      {onCover
        ? <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('back')} style={styles.thumbnail} onPress={onCover} />
        : <View style={styles.thumbnail}>
            <Image url={pic} style={styles.thumbnail} />
            <View pointerEvents="none" style={styles.rim} />
          </View>}
      <Animated.View style={[styles.label, transition]}>
        <Text size={17} style={styles.name} numberOfLines={1}>{name}</Text>
        <Text size={13} color={theme['c-700']} numberOfLines={1}>{[singer, album].filter(Boolean).join(' · ')}</Text>
      </Animated.View>
      <TrackAction active={timeInfo.active} accessibilityLabel={t('timeout_exit_tip_off')} onPress={() => { timer.current?.show() }}>
        <AppIcon name="timer" size={20} color={timeInfo.active ? theme['c-primary'] : theme['c-font']} />
      </TrackAction>
      <TrackAction accessibilityLabel={t('play_detail_setting_title')} onPress={() => { popup.current?.show() }}>
        <AppIcon name="sliders" size={20} />
      </TrackAction>
      <TimeoutExitEditModal ref={timer} timeInfo={timeInfo} />
      <SettingPopup ref={popup} direction="vertical" />
    </VerticalDrag>
  )
})

const styles = StyleSheet.create({
  dismiss: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  grabber: { width: 40, height: 5, borderRadius: 2.5 },
  track: { height: thumbnail.size + 2 * thumbnail.top, flexDirection: 'row', alignItems: 'center', paddingLeft: thumbnail.left, paddingRight: 18, marginBottom: 12, gap: 2 },
  thumbnail: { width: thumbnail.size, height: thumbnail.size, borderRadius: 9 },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 9, borderWidth: 0.75, borderColor: 'rgba(255,255,255,0.22)' },
  label: { flex: 1, marginHorizontal: 10, gap: 2 },
  name: { fontWeight: '700', letterSpacing: -0.4 },
  hitArea: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  action: { width: 38, height: 38, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth * 1.4, alignItems: 'center', justifyContent: 'center' },
})
