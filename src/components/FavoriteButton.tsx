import { type ReactNode, useEffect, useState, useSyncExternalStore } from 'react'
import { Animated, StyleSheet } from 'react-native'
import { LIST_IDS } from '@/config/constant'
import { addListMusics, getListMusics, removeListMusics } from '@/core/list'
import { useI18n } from '@/lang'
import settingState from '@/store/setting/state'
import { MOTION_DURATION } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import AppIcon from './common/AppIcon'
import { useGlassColors } from './common/Glass'
import { toast } from '@/utils/tools'
import { haptic } from '@/utils/haptics'
import SpringPressable from './common/SpringPressable'

let favorites = new Set<string>()
const listeners = new Set<() => void>()
const update = (ids: string[]) => {
  if (!ids.includes(LIST_IDS.LOVE)) return
  void getListMusics(LIST_IDS.LOVE).then(list => {
    favorites = new Set(list.map(song => song.id))
    listeners.forEach(notify => { notify() })
  })
}

// Share one favorites index across all visible rows. Only changed hearts re-render.
const subscribe = (notify: () => void) => {
  if (!listeners.size) {
    global.app_event.on('myListMusicUpdate', update)
    update([LIST_IDS.LOVE])
  }
  listeners.add(notify)
  return () => {
    listeners.delete(notify)
    if (!listeners.size) global.app_event.off('myListMusicUpdate', update)
  }
}

export const useFavorite = (id: string | null) => useSyncExternalStore(subscribe, () => id != null && favorites.has(id))

const rays = Array.from({ length: 6 }, (_, i) => {
  const angle = i * Math.PI / 3 - Math.PI / 2
  return { x: Math.cos(angle), y: Math.sin(angle) }
})

const FavoriteBurst = ({ phase, children }: { phase: Animated.Value, children: ReactNode }) => {
  const { theme, accent } = useGlassColors()
  const heartScale = phase.interpolate({ inputRange: [0, 0.22, 0.6, 1], outputRange: [1, 1.2, 0.97, 1] })
  const opacity = phase.interpolate({ inputRange: [0, 0.14, 1], outputRange: [0, 0.85, 0] })
  const scale = phase.interpolate({ inputRange: [0, 0.2, 1], outputRange: [0.6, 1, 0.25] })
  const offset = (direction: number) => phase.interpolate({ inputRange: [0, 1], outputRange: [10 * direction, 21 * direction] })
  return <>
    <Animated.View style={{ transform: [{ scale: heartScale }] }}>{children}</Animated.View>
    {rays.map(({ x, y }, i) => (
      <Animated.View key={i} pointerEvents="none" style={[styles.spark, {
        backgroundColor: theme['c-primary-alpha-800'],
        opacity,
        transform: [{ translateX: offset(x) }, { translateY: offset(y) }, { scale }],
      }]}>
        <Animated.View style={[styles.core, { backgroundColor: accent }]} />
      </Animated.View>
    ))}
  </>
}

export default ({ song, compact = false }: { song: LX.Music.MusicInfo, compact?: boolean }) => {
  const selected = useFavorite(song.id)
  const [saving, setSaving] = useState(false)
  const [burst, setBurst] = useState<{ id: string, progress: Animated.Value } | null>(null)
  const reduced = useReducedMotion()
  const { theme, accent } = useGlassColors()
  const t = useI18n()

  useEffect(() => {
    if (!burst) return
    const animation = Animated.timing(burst.progress, {
      toValue: 1, duration: MOTION_DURATION.slow, useNativeDriver: true, isInteraction: false,
    })
    animation.start(({ finished }) => { if (finished) setBurst(null) })
    return () => { animation.stop() }
  }, [burst])

  const toggle = async() => {
    haptic.confirm()
    setSaving(true)
    try {
      if (selected) await removeListMusics(LIST_IDS.LOVE, [song.id])
      else {
        const added = await addListMusics(LIST_IDS.LOVE, [song], settingState.setting['list.addMusicLocationType'])
        if (added && !reduced) setBurst({ id: song.id, progress: new Animated.Value(0) })
      }
    } catch {
      toast(t('library_save_error'))
    } finally {
      setSaving(false)
    }
  }
  const phase = burst && burst.id == song.id && selected && !reduced ? burst.progress : null
  const heart = <AppIcon name="heart" filled={selected} size={compact ? 21 : 22}
    color={selected ? accent : theme[compact ? 'c-font' : 'c-650']} />
  return (
    <SpringPressable accessibilityRole="togglebutton" accessibilityState={{ checked: selected }}
      accessibilityLabel={t(selected ? 'library_unfavorite' : 'collect') + ' ' + song.name}
      disabled={saving} scaleTo={0.78} contentStyle={styles.button} onPress={() => { void toggle() }}>
      {phase ? <FavoriteBurst phase={phase}>{heart}</FavoriteBurst> : heart}
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  button: { width: 42, height: 46, justifyContent: 'center', alignItems: 'center' },
  spark: { position: 'absolute', padding: 1.5, borderRadius: 3 },
  core: { width: 3, height: 3, borderRadius: 1.5 },
})
