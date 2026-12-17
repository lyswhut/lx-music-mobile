import { memo, useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'
import { Animated, AppState, Image as RNImage, Modal, Pressable, ScrollView, StyleSheet, useAnimatedValue, useWindowDimensions, View } from 'react-native'
import { startChorusPreview, stopChorusPreview, subscribeChorusPreviewProgress } from '@/core/player/chorusPreview'
import { useI18n } from '@/lang'
import { createSpringConfig } from '@/theme/motion'
import { TYPOGRAPHY } from '@/theme/typography'
import { coverUrl } from '@/utils/cover'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { toast } from '@/utils/tools'
import AppIcon, { isAppIconName } from './AppIcon'
import Glass, { Backdrop, useGlassColors } from './Glass'
import Image, { defaultHeaders } from './Image'
import SpringPressable from './SpringPressable'
import Text from './Text'

interface PeekAction {
  id: string
  label: string
  icon?: string
  danger?: boolean
  onPress: () => void
}

export type PeekPreviewTarget =
  | { kind: 'track', song: LX.Music.MusicInfo, actions?: PeekAction[] }
  | { kind: 'playlist', title: string, subtitle?: string, pic?: string | null, tracks?: LX.Music.MusicInfo[], actions?: PeekAction[] }

let current: PeekPreviewTarget | null = null
const listeners = new Set<() => void>()
const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}

const setTarget = (target: PeekPreviewTarget | null) => {
  current = target
  listeners.forEach(notify => { notify() })
}

export const openPeekPreview = (target: PeekPreviewTarget) => {
  if (current?.kind == 'track') void stopChorusPreview()
  setTarget(target)
}

const dismiss = async(action?: PeekAction) => {
  const target = current
  if (!target) return
  setTarget(null)
  if (target.kind == 'track') await stopChorusPreview()
  action?.onPress()
}

export const closePeekPreview = () => { void dismiss() }

// Two clipped semicircles keep the ring continuous without an SVG dependency.
const ProgressRing = ({ progress, color }: { progress: number, color: string }) => (
  <View style={styles.ring}>
    <View style={[styles.circle, { borderColor: color, opacity: 0.25 }]} />
    {[0, 1].map(side => {
      const angle = Math.min(1, Math.max(0, progress * 2 - side)) * 180
      return (
        <View key={side} style={[styles.half, { left: side ? 0 : 14 }]}>
          <View style={[styles.ring, { left: side ? 0 : -14, transform: [{ rotate: `${angle}deg` }] }]}>
            <View style={[styles.half, { left: side ? 14 : 0 }]}>
              <View style={[styles.circle, { left: side ? -14 : 0, borderColor: color }]} />
            </View>
          </View>
        </View>
      )
    })}
    <AppIcon name="wave" size={15} color={color} />
  </View>
)

const Audition = ({ song }: { song: LX.Music.MusicInfo }) => {
  const t = useI18n()
  const { accent, primaryText } = useGlassColors()
  const [progress, setProgress] = useState(0)
  useEffect(() => subscribeChorusPreviewProgress(setProgress), [])

  const start = () => {
    void startChorusPreview(song).catch(error => {
      console.warn('Chorus preview failed', error)
      toast(t('load_failed'))
    })
  }
  const stop = () => { void stopChorusPreview() }
  const label = progress < 0 ? t('peek_loading') : progress > 0 ? t('peek_previewing') : t('peek_hold_preview')
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPressIn={start} onPressOut={stop}
      onTouchEnd={stop} onTouchCancel={stop}
      style={({ pressed }) => [styles.audition, { backgroundColor: accent, opacity: pressed ? 0.9 : 1 }]}>
      <ProgressRing progress={progress} color={primaryText} />
      <Text style={styles.holdLabel} color={primaryText}>{label}</Text>
    </Pressable>
  )
}

const Preview = ({ target }: { target: PeekPreviewTarget }) => {
  const { width, height } = useWindowDimensions()
  const { theme, divider, surface } = useGlassColors()
  const t = useI18n()
  const reduced = useReducedMotion()
  const scale = useAnimatedValue(reduced ? 1 : 0.84)
  const title = target.kind == 'track' ? target.song.name : target.title
  const subtitle = target.kind == 'track' ? [target.song.singer, target.song.meta.albumName].filter(Boolean).join(' · ') : target.subtitle
  const pic = coverUrl(target.kind == 'track' ? target.song.meta.picUrl : target.pic ?? target.tracks?.[0]?.meta.picUrl, 480)
  const artSize = Math.min(width * 0.54, height * 0.3, 240)
  const borderColor = theme['c-border-background']

  useLayoutEffect(() => {
    scale.setValue(reduced ? 1 : 0.84)
    if (reduced) return
    const pop = Animated.spring(scale, { ...createSpringConfig('bouncy'), toValue: 1 })
    pop.start()
    return () => { pop.stop() }
  }, [scale, reduced, target])

  useEffect(() => {
    const subscription = AppState.addEventListener('change', state => {
      if (state != 'active') closePeekPreview()
    })
    return () => { subscription.remove() }
  }, [])

  return (
    <Modal transparent hardwareAccelerated statusBarTranslucent animationType="none" onRequestClose={closePeekPreview}>
      <View style={styles.frame} accessibilityViewIsModal onAccessibilityEscape={closePeekPreview}>
        <Backdrop style={StyleSheet.absoluteFill} pointerEvents="none">
          {!!pic && <RNImage blurRadius={28} source={{ uri: pic.startsWith('/') ? 'file://' + pic : pic, headers: defaultHeaders }} style={styles.backdrop} />}
        </Backdrop>
        <Glass live radius={0} variant="sheet" onArtwork />
        <Pressable style={styles.scrim} accessible={false} onPress={closePeekPreview} />
        <ScrollView style={styles.scroll} contentContainerStyle={styles.stack} showsVerticalScrollIndicator={false}>
          <Animated.View style={[styles.card, { borderColor, transform: [{ scale }] }]}>
            <Glass radius={28} variant="sheet" live />
            <Image url={pic} style={[styles.art, { width: artSize, height: artSize }]} />
            <Pressable accessibilityRole="button" accessibilityLabel={t('close')} onPress={closePeekPreview}
              hitSlop={6} style={[styles.close, { backgroundColor: surface }]}>
              <AppIcon name="close" size={18} />
            </Pressable>
            <Text style={styles.title} accessibilityRole="header" numberOfLines={2}>{title}</Text>
            {!!subtitle && <Text style={styles.sub} color={theme['c-font-label']} numberOfLines={2}>{subtitle}</Text>}
            {target.kind == 'track'
              ? <Audition key={target.song.id} song={target.song} />
              : target.tracks?.slice(0, 3).map((song, i) => (
                  <View style={styles.track} key={`${song.id}-${i}`}>
                    <Text style={styles.number} color={theme['c-font-label']}>{i + 1}</Text>
                    <Text style={styles.trackName} numberOfLines={1}>{song.name}</Text>
                    <Text color={theme['c-font-label']} style={styles.artist} numberOfLines={1}>{song.singer}</Text>
                  </View>
              ))}
          </Animated.View>
          {!!target.actions?.length && (
            <View style={[styles.menu, { borderColor }]}>
              <Glass radius={22} variant="sheet" live />
              {target.actions.map((action, index) => {
                const color = action.danger ? (theme.isDark ? '#FF8089' : '#B51932') : theme['c-font']
                return (
                  <SpringPressable key={action.id} accessibilityRole="button" accessibilityLabel={action.label}
                    onPress={() => { void dismiss(action) }} scaleTo={0.98}
                    contentStyle={[styles.action, index > 0 && { borderTopColor: divider, borderTopWidth: StyleSheet.hairlineWidth }]}>
                    <Text style={styles.actionText} color={color}>{action.label}</Text>
                    {!!action.icon && isAppIconName(action.icon) && <AppIcon name={action.icon} size={21} color={color} />}
                  </SpringPressable>
                )
              })}
            </View>
          )}
        </ScrollView>
      </View>
    </Modal>
  )
}

export default memo(() => {
  const target = useSyncExternalStore(subscribe, () => current)
  useEffect(() => closePeekPreview, [])
  return target ? <Preview target={target} /> : null
})

const styles = StyleSheet.create({
  frame: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20, paddingVertical: 36 },
  backdrop: { width: '100%', height: '100%', opacity: 0.3 },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,12,18,0.38)' },
  scroll: { flexGrow: 0, width: '100%', maxWidth: 364 },
  stack: { gap: 12, padding: 6 },
  card: { alignItems: 'center', padding: 18, borderRadius: 28, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  art: { borderRadius: 20, marginBottom: 16 },
  close: { position: 'absolute', right: 10, top: 10, width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  title: { ...TYPOGRAPHY.title, textAlign: 'center' },
  sub: { ...TYPOGRAPHY.body, marginTop: 3, textAlign: 'center' },
  track: { flexDirection: 'row', alignItems: 'center', width: '100%', gap: 8, marginTop: 10 },
  trackName: { ...TYPOGRAPHY.body, flex: 1 },
  number: { ...TYPOGRAPHY.caption, width: 18, textAlign: 'center', fontVariant: ['tabular-nums'] },
  artist: { ...TYPOGRAPHY.caption, maxWidth: '40%' },
  menu: { paddingHorizontal: 18, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, overflow: 'hidden' },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingVertical: 10, gap: 12 },
  actionText: { ...TYPOGRAPHY.body, flex: 1, fontWeight: '500' },
  audition: { marginTop: 16, borderRadius: 25, alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, padding: 11 },
  holdLabel: { ...TYPOGRAPHY.body, fontWeight: '600', flexShrink: 1 },
  ring: { width: 28, height: 28, justifyContent: 'center', alignItems: 'center' },
  circle: { position: 'absolute', top: 0, width: 28, height: 28, borderRadius: 14, borderWidth: 2 },
  half: { position: 'absolute', top: 0, width: 14, height: 28, overflow: 'hidden' },
})
