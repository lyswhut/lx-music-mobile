import { memo, useRef } from 'react'
import { Animated, StyleSheet, TouchableOpacity, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Text from '@/components/common/Text'
import ProgressBar from '@/components/player/ProgressBar'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { collectMusic, uncollectMusic } from '@/core/player/player'
import { useI18n } from '@/lang'
import { useBufferProgress } from '@/plugins/player'
import { useProgress } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { TrackAction, useTrackTransition } from '../components/Header'
import { type LyricMotion } from '../useLyricMotion'
import SongActions, { MinimalSongActions, openArtist, openComments, type SongActionsProps } from './components/SongActions'
import MoreBtn, { type ToolbarProps } from './components/MoreBtn'
import PlayInfo from './components/PlayInfo'
import ControlBtn from './components/ControlBtn'

export const MinimalTrackTitle = memo(({ song, compact }: { song: LX.Music.MusicInfo, compact: boolean }) => {
  const transition = useTrackTransition(song.id)
  const theme = useTheme()
  return (
    <Animated.View style={[compact ? styles.compactCaption : styles.caption, transition]}>
      <Text size={compact ? 17 : 23} style={[styles.name, !compact && styles.center]} numberOfLines={compact ? 1 : 2}>{song.name}</Text>
      {!!song.singer.trim() && <Text size={compact ? 13 : 15} color={theme['c-700']} style={!compact && styles.center} numberOfLines={1}>
        {song.singer}
      </Text>}
    </Animated.View>
  )
})

const MinimalProgress = () => {
  const { progress, maxPlayTime } = useProgress()
  const buffered = useBufferProgress()
  return <ProgressBar progress={progress} duration={maxPlayTime} buffered={buffered} />
}

export const TrackTitle = memo(({ favorite, compact, ...actions }: SongActionsProps & { favorite: boolean, compact: boolean }) => {
  const { id, name, singer, meta: { albumName }, source } = actions.song
  const transition = useTrackTransition(id)
  const theme = useTheme()
  const t = useI18n()
  const reduced = useReducedMotion()
  const heartScale = useRef(new Animated.Value(1)).current

  const handleToggleFavorite = () => {
    haptic.confirm()
    if (!reduced) {
      Animated.sequence([
        Animated.spring(heartScale, { toValue: 1.32, stiffness: 600, damping: 16, mass: 0.5, useNativeDriver: true }),
        Animated.spring(heartScale, { toValue: 1, stiffness: 360, damping: 18, mass: 0.6, useNativeDriver: true }),
      ]).start()
    }
    if (favorite) uncollectMusic()
    else collectMusic()
  }

  return (
    <View style={[styles.title, compact && styles.shortTitle]}>
      <Animated.View style={[compact ? styles.shortInfo : styles.info, transition]}>
        <Text size={compact ? 17 : 23} style={styles.name} numberOfLines={compact ? 1 : 2}>{name}</Text>
        <View style={styles.subtitle}>
          {!!singer.trim() && (
            <TouchableOpacity accessibilityRole="button" accessibilityLabel={`${t('artist_page_title')} ${singer}`}
              hitSlop={6} activeOpacity={0.5} style={styles.singer}
              onPress={() => { void openArtist(actions.song) }}>
              <Text size={compact ? 13 : 15} color={theme['c-800']} style={styles.artist} numberOfLines={1}>{singer}</Text>
              <AppIcon name="chevron-right" size={compact ? 12 : 14} color={theme['c-700']} />
            </TouchableOpacity>
          )}
          {!!albumName && <Text size={compact ? 13 : 15} color={theme['c-650']} numberOfLines={1} style={styles.album}>
            {singer.trim() ? ' · ' : ''}{albumName}
          </Text>}
        </View>
      </Animated.View>
      <View style={styles.actions}>
        <TrackAction
          accessibilityRole="togglebutton"
          accessibilityState={{ checked: favorite }}
          accessibilityLabel={t(favorite ? 'library_unfavorite' : 'collect')}
          active={favorite}
          onPress={handleToggleFavorite}
        >
          <Animated.View style={{ transform: [{ scale: heartScale }] }}>
            <AppIcon name="heart" filled={favorite} color={favorite ? theme['c-primary'] : theme['c-font']} size={21} />
          </Animated.View>
        </TrackAction>
        {source != 'local' && (
          <TrackAction accessibilityLabel={t('play_detail_comments')} onPress={openComments}>
            <AppIcon name="comment" size={20} />
          </TrackAction>
        )}
        <SongActions {...actions} />
      </View>
    </View>
  )
})

interface Props extends ToolbarProps {
  motion: LyricMotion
  minimalMode: boolean
  song: LX.Music.MusicInfo | null
  split: boolean
  compact: boolean
  bottom: number
  onHeight: (height: number) => void
  onProgressHeight: (height: number) => void
}

export default memo(({ panel, onSelect, selection, minimalMode, song, split, compact, motion: { progress, hidden }, bottom, onHeight, onProgressHeight }: Props) => {
  const fade = (start: number, end: number) => progress.interpolate({
    inputRange: [start, end], outputRange: [1, 0], extrapolate: 'clamp',
  })
  return (
    <Animated.View
      pointerEvents={hidden ? 'none' : 'box-none'} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
      onLayout={({ nativeEvent }) => { onHeight(nativeEvent.layout.height) }}
      style={[styles.container, minimalMode && styles.minimalPlayer, compact && styles.shortPlayer, { transform: [{ translateY: Animated.multiply(progress, bottom) }] }]}>
      <View pointerEvents="box-none" nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_player}>
        <Animated.View
          onLayout={({ nativeEvent }) => { onProgressHeight(nativeEvent.layout.height) }}
          pointerEvents={!split && panel == 'lyrics' ? 'none' : 'auto'}
          importantForAccessibility={!split && panel == 'lyrics' ? 'no-hide-descendants' : 'auto'}
          style={{
            opacity: split ? 1 : Animated.multiply(fade(0.54, 0.98), selection.lyrics.interpolate({
              inputRange: [0, 0.78], outputRange: [1, 0], extrapolate: 'clamp',
            })),
          }}
        >
          {minimalMode ? <MinimalProgress /> : <PlayInfo />}
        </Animated.View>
        <Animated.View style={{ opacity: fade(0.2, 0.68) }}><ControlBtn compact={compact} /></Animated.View>
        <Animated.View style={[minimalMode && !compact && styles.minimalToolbar, { opacity: fade(0, 0.34) }]}>
          {minimalMode
            ? <MinimalSongActions song={song} panel={panel} onSelect={onSelect} />
            : <MoreBtn panel={panel} onSelect={onSelect} selection={selection} />}
        </Animated.View>
      </View>
    </Animated.View>
  )
})

const styles = StyleSheet.create({
  container: { position: 'absolute', bottom: 0, zIndex: 1, width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 20, paddingBottom: 18, paddingTop: 8 },
  minimalPlayer: { maxWidth: 484, paddingHorizontal: 22, paddingBottom: 26 },
  minimalToolbar: { marginTop: 8 },
  shortPlayer: { paddingHorizontal: 12, paddingTop: 0, paddingBottom: 6 },
  caption: { width: '100%', maxWidth: 484, alignSelf: 'center', paddingHorizontal: 22, paddingTop: 12, marginBottom: 8, gap: 2 },
  compactCaption: { flex: 1, justifyContent: 'center', paddingRight: 22 },
  center: { textAlign: 'center' },
  title: { flexDirection: 'row', alignItems: 'center', width: '100%', maxWidth: 540, alignSelf: 'center', paddingHorizontal: 20, paddingTop: 8, marginBottom: 8 },
  info: { flex: 1, paddingRight: 10 },
  shortTitle: { flex: 1.5, width: 'auto', flexDirection: 'column', alignItems: 'flex-start', justifyContent: 'center', paddingHorizontal: 4, paddingTop: 0, marginBottom: 0 },
  shortInfo: { width: '100%', paddingRight: 8 },
  name: { fontWeight: '700', letterSpacing: -0.4, marginBottom: 4, includeFontPadding: false },
  subtitle: { flexDirection: 'row', alignItems: 'center' },
  singer: { flexDirection: 'row', alignItems: 'center', gap: 2, maxWidth: '100%' },
  artist: { flexShrink: 1, fontWeight: '600' },
  album: { flexShrink: 1 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 2 },
})
