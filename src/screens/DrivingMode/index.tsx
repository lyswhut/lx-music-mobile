import { memo, useCallback, useEffect } from 'react'
import { AppState, Platform, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { useFavorite } from '@/components/FavoriteButton'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon'
import Glass from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import { collectMusic, playNext, playPrev, togglePlay, uncollectMusic } from '@/core/player/player'
import { useI18n } from '@/lang'
import { useLrcPlay } from '@/plugins/lyric'
import { useStatusbarHeight } from '@/store/common/hook'
import { useIsPlay, usePlayerMusicInfo, usePlayMusicInfo } from '@/store/player/hook'
import { haptic } from '@/utils/haptics'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { getSafeAreaInsetsSync, screenkeepAwake, screenUnkeepAwake } from '@/utils/nativeModules/utils'

let drivingModeOpen = false

const LyricLine = memo(({ size }: { size: number }) => {
  const { text } = useLrcPlay()
  return <Text numberOfLines={1} style={[styles.lyric, { fontSize: size }]}>{text}</Text>
})

export default ({ componentId }: { componentId: string }) => {
  const t = useI18n()
  const { width, height } = useWindowDimensions()
  const statusBarHeight = useStatusbarHeight()
  const bottomInset = Platform.OS == 'ios' ? getSafeAreaInsetsSync().bottom : 0
  const { name, singer } = usePlayerMusicInfo()
  const { musicInfo } = usePlayMusicInfo()
  const song = musicInfo && 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
  const playing = useIsPlay()
  const favorite = useFavorite(song?.id ?? null)
  const compact = height < 480
  const singleRow = width >= 600 || compact
  const iconSize = Math.min(88, Math.max(40, Math.min(width / (singleRow ? 8 : 5), height * 0.16)))
  const exit = useCallback(() => {
    void Navigation.dismissModal(componentId)
    return true
  }, [componentId])
  useBackHandler(exit)

  useEffect(() => {
    // A car Bluetooth reconnect can request the modal while it is already open.
    if (drivingModeOpen) {
      exit()
      return
    }
    drivingModeOpen = true
    const wasAwake = global.lx.isScreenKeepAwake
    const update = () => {
      if (AppState.currentState == 'active') screenkeepAwake()
      else screenUnkeepAwake()
    }
    update()
    const listener = AppState.addEventListener('change', update)
    return () => {
      drivingModeOpen = false
      listener.remove()
      if (wasAwake && AppState.currentState == 'active') screenkeepAwake()
      else screenUnkeepAwake()
    }
  }, [exit])

  const button = (icon: AppIconName, label: string, action: () => void) => {
    const primary = icon == 'play' || icon == 'pause'
    const heart = icon == 'heart'
    const color = primary ? '#081815' : heart && favorite ? '#FF879B' : '#FFFFFF'
    return (
      <SpringPressable accessibilityRole={heart ? 'togglebutton' : 'button'} accessibilityLabel={label}
        accessibilityState={{ checked: heart ? favorite : undefined, disabled: !song }}
        disabled={!song} style={[styles.slot, !song && styles.disabled]} scaleTo={0.96}
        contentStyle={[styles.button, primary && styles.primary]}
        onPress={() => {
          haptic.impact()
          action()
        }}>
        <Glass variant="lens" onArtwork radius={28} />
        <AppIcon name={icon} filled={!heart || favorite} size={iconSize} color={color} />
        <Text numberOfLines={1} adjustsFontSizeToFit style={[styles.caption, { color }]}>{label}</Text>
      </SpringPressable>
    )
  }
  const prev = button('prev', t('play_prev'), () => { void playPrev() })
  const play = button(playing ? 'pause' : 'play', t(playing ? 'pause' : 'play'), togglePlay)
  const next = button('next', t('play_next'), () => { void playNext() })
  const heart = button('heart', t(favorite ? 'library_unfavorite' : 'collect'), favorite ? uncollectMusic : collectMusic)

  return (
    <View style={[styles.screen, { paddingTop: statusBarHeight, paddingBottom: (compact ? 12 : 24) + bottomInset }]}>
      <StatusBar barStyle="light-content" backgroundColor="transparent" translucent />
      <View style={styles.top}>
        <LyricLine size={compact ? 20 : 24} />
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('driving_mode_exit')}
          contentStyle={styles.exit} onPress={exit}>
          <AppIcon name="close" size={26} color="#FFFFFF" />
          <Text style={styles.exitLabel}>{t('driving_mode_exit')}</Text>
        </SpringPressable>
      </View>
      <View style={styles.track}>
        <Text accessibilityRole="header" numberOfLines={compact ? 1 : 2} adjustsFontSizeToFit
          style={[styles.title, { fontSize: compact ? 36 : Math.min(72, width * 0.12) }]}>
          {song ? name : t('now_queue_empty')}
        </Text>
        {!!singer && <Text numberOfLines={1} style={[styles.artist, { fontSize: compact ? 22 : 30 }]}>{singer}</Text>}
      </View>
      <View style={[styles.controls, singleRow && styles.singleRow]}>
        <View style={styles.row}>{prev}{play}</View>
        <View style={styles.row}>{next}{heart}</View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, paddingHorizontal: 18, paddingBottom: 24, backgroundColor: '#000000' },
  compact: { paddingBottom: 12 },
  top: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 6 },
  lyric: { flex: 1, color: '#B1EDDA', fontWeight: '500' },
  exit: { minHeight: 52, flexDirection: 'row', gap: 6, alignItems: 'center', paddingHorizontal: 12, borderRadius: 26, backgroundColor: '#242529' },
  exitLabel: { color: '#FFFFFF', fontSize: 16, fontWeight: '600' },
  track: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  title: { color: '#FFFFFF', fontWeight: '700', textAlign: 'center' },
  artist: { color: '#CCD0D6', fontWeight: '500', textAlign: 'center' },
  controls: { flex: 1.35, gap: 14, maxHeight: 464, width: '100%', maxWidth: 1180, alignSelf: 'center' },
  singleRow: { flexDirection: 'row', maxHeight: 256 },
  row: { flex: 1, flexDirection: 'row', gap: 14 },
  slot: { flex: 1 },
  button: { flex: 1, borderRadius: 28, alignItems: 'center', justifyContent: 'center', gap: 4, backgroundColor: '#24262B' },
  primary: { backgroundColor: '#B3FFE9' },
  disabled: { opacity: 0.46 },
  caption: { fontWeight: '600', fontSize: 18, paddingHorizontal: 8 },
})
