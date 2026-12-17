import { useCallback, useEffect, useRef, useState } from 'react'
import { Animated, FlatList, StyleSheet, useAnimatedValue, View } from 'react-native'
import { useDockInset } from '@/components/BottomDock'
import MusicAddModal, { type MusicAddModalType } from '@/components/MusicAddModal'
import { useTrackActions } from '@/components/OnlineList/listAction'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon'
import FastScroller, { INDEX_MIN_TRACKS, INDEX_WIDTH } from '@/components/common/FastScroller'
import { useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { materializeSmartPlaylist, type SmartPlaylistSummary } from '@/core/music/smartPlaylists'
import { addTempPlayList } from '@/core/player/tempPlayList'
import { type Message, useI18n } from '@/lang'
import commonState from '@/store/common/state'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { createTimingConfig } from '@/theme/motion'
import { getRandom } from '@/utils/common'
import { coverUrl } from '@/utils/cover'
import { useLayout } from '@/utils/hooks'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import { ITEM_HEIGHT } from './Mylist/MusicList/ListItem'
import { playCollection } from './TrackCollection'

interface Props {
  summary: SmartPlaylistSummary
  onBack: () => void
  onSaved: (id: string) => void
}

const Track = ({ song, active, split, play, add }: {
  song: LX.Music.MusicInfo
  active: boolean
  split: boolean
  play: () => void
  add: () => void
}) => {
  const { theme, accent, divider } = useGlassColors()
  const t = useI18n()
  const { favorite, toggleFavorite, preview, accessibilityActions, onAccessibilityAction } = useTrackActions(song, {
    add,
    playNext: () => {
      addTempPlayList([{ listId: '', musicInfo: song, isTop: true }])
      toast(`${t('swipe_play_next')} · ${song.name}`)
    },
  })
  return (
    <View style={[styles.track, split && styles.trackColumn, { borderBottomColor: divider }]}>
      <SpringPressable accessibilityRole="button" accessibilityActions={accessibilityActions} onAccessibilityAction={onAccessibilityAction}
        style={styles.flex} contentStyle={styles.trackButton} onPress={play} onLongPress={preview}>
        <Image url={coverUrl(song.meta.picUrl, 220)} style={styles.art} />
        <View style={styles.flex}>
          <Text size={17} numberOfLines={1} maxFontSizeMultiplier={1.3} style={styles.name} color={active ? accent : theme['c-font']}>{song.name}</Text>
          <Text size={14} numberOfLines={1} maxFontSizeMultiplier={1.3} color={theme['c-650']}>{song.singer}</Text>
        </View>
      </SpringPressable>
      <SpringPressable accessibilityRole="togglebutton" accessibilityState={{ checked: favorite }}
        accessibilityLabel={t(favorite ? 'library_unfavorite' : 'collect') + ' ' + song.name}
        contentStyle={styles.target} onPress={toggleFavorite}>
        <AppIcon name="heart" filled={favorite} size={21} color={favorite ? accent : theme['c-650']} />
      </SpringPressable>
    </View>
  )
}

export default ({ summary, onBack, onSaved }: Props) => {
  const t = useI18n()
  const { theme, accent, primaryText, surface } = useGlassColors()
  const { contentMaxWidth, gutter, isTablet } = useResponsive()
  const canvas = [styles.canvas, { maxWidth: contentMaxWidth }]
  const columns = isTablet ? 2 : 1
  const inset = useDockInset()
  const current = usePlayerMusicInfo()
  const reduced = useReducedMotion()
  const enter = useAnimatedValue(reduced ? 1 : 0)
  const list = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const add = useRef<MusicAddModalType>(null)
  const { height, onLayout } = useLayout()
  const [saving, setSaving] = useState(false)
  const [savedId, setSavedId] = useState<string>()
  const { tracks, tint } = summary
  const title = t(summary.titleKey as keyof Message)
  const indexed = tracks.length >= INDEX_MIN_TRACKS
  const play = (index: number) => { playCollection('smart__' + summary.id, tracks, index, title) }
  const shuffle = () => {
    updateSetting({ 'player.togglePlayMethod': MUSIC_TOGGLE_MODE.random })
    play(getRandom(0, tracks.length))
  }
  const save = async() => {
    setSaving(true)
    try {
      const { id, name } = await materializeSmartPlaylist(summary, title)
      setSavedId(id)
      toast(t('smart_playlist_saved', { name }))
    } catch {
      toast(t('library_save_error'))
    } finally {
      setSaving(false)
    }
  }
  useBackHandler(useCallback(() => {
    if (commonState.navActiveId != 'nav_library' || Object.keys(commonState.componentIds).length != 1) return false
    onBack()
    return true
  }, [onBack]))
  useEffect(() => {
    const motion = Animated.timing(enter, { ...createTimingConfig('normal', reduced), toValue: 1 })
    motion.start()
    return () => { motion.stop() }
  }, [enter, reduced])

  return (
    <Animated.View style={[StyleSheet.absoluteFill, {
      backgroundColor: theme['c-content-background'],
      opacity: enter,
      transform: [{ translateX: enter.interpolate({ inputRange: [0, 1], outputRange: [24, 0] }) }],
    }]}>
      <View style={[canvas, styles.header, { paddingLeft: gutter - 15, paddingRight: gutter }]}>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('back')} contentStyle={styles.target} onPress={onBack}>
          <AppIcon name="back" size={24} color={accent} />
        </SpringPressable>
        <Text accessibilityRole="header" size={21} numberOfLines={1} style={[styles.flex, styles.title]}>{title}</Text>
        <Text size={14} color={theme['c-650']}>{t('library_count', { n: tracks.length })}</Text>
      </View>
      <View style={[canvas, styles.flex]}>
        <FlatList key={columns} ref={list} data={tracks} keyExtractor={item => item.id} showsVerticalScrollIndicator={!indexed}
          numColumns={columns} columnWrapperStyle={isTablet ? styles.trackColumns : undefined}
          contentContainerStyle={{ paddingBottom: inset + 20, paddingHorizontal: gutter }} style={indexed && { marginRight: INDEX_WIDTH }}
          ListHeaderComponent={<View style={[styles.controls, isTablet && styles.wideControls]} onLayout={onLayout}>
            <View style={[styles.rule, { backgroundColor: tint + (theme.isDark ? '29' : '12') }]}>
              <AppIcon name={summary.icon as AppIconName} color={tint} size={28} />
              <Text size={15} style={styles.flex}>{t(summary.descKey as keyof Message)}</Text>
            </View>
            {!!tracks.length && <View style={[styles.actions, isTablet && styles.wideActions]}>
              <SpringPressable accessibilityRole="button" style={styles.flex} contentStyle={[styles.button, { backgroundColor: surface }]}
                onPress={() => {
                  updateSetting({ 'player.togglePlayMethod': MUSIC_TOGGLE_MODE.list })
                  play(0)
                }}>
                <AppIcon name="play" filled size={18} color={accent} />
                <Text size={15} style={styles.buttonText} color={accent}>{t('play_all')}</Text>
              </SpringPressable>
              <SpringPressable accessibilityRole="button" style={styles.flex} contentStyle={[styles.button, { backgroundColor: surface }]} onPress={shuffle}>
                <AppIcon name="shuffle" size={18} color={accent} />
                <Text size={15} style={styles.buttonText} color={accent}>{t('play_shuffle')}</Text>
              </SpringPressable>
            </View>}
            {(!!tracks.length || !!savedId) && <SpringPressable accessibilityRole="button" disabled={saving} accessibilityState={{ busy: saving }}
              style={isTablet && styles.flex}
              contentStyle={[styles.button, { backgroundColor: accent }]} onPress={savedId ? () => { onSaved(savedId) } : save}>
              <AppIcon name={savedId ? 'check' : 'plus'} size={19} color={primaryText} />
              <Text size={15} style={styles.buttonText} color={primaryText}>
                {savedId ? t('smart_playlist_saved', { name: title }) : t('smart_playlist_save')}
              </Text>
              {!!savedId && <AppIcon name="chevron-right" color={primaryText} size={18} />}
            </SpringPressable>}
          </View>}
          ListEmptyComponent={<Text color={theme['c-650']} style={styles.empty}>{t('smart_playlist_empty')}</Text>}
          renderItem={({ item, index }) => (
            <Track song={item} active={item.id == current.id} split={isTablet} play={() => { play(index) }}
              add={() => { add.current?.show({ musicInfo: item, listId: '', isMove: false }) }} />
          )}
          getItemLayout={(_, index) => ({ length: ITEM_HEIGHT, offset: height + index * ITEM_HEIGHT, index })}
          onScrollToIndexFailed={({ index }) => { list.current?.scrollToOffset({ offset: height + index * ITEM_HEIGHT, animated: false }) }}
        />
        {indexed && <FastScroller tracks={tracks} bottom={inset}
          onJump={index => { list.current?.scrollToIndex({ index: Math.floor(index / columns), animated: false }) }} />}
      </View>
      <MusicAddModal ref={add} />
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  canvas: { width: '100%', alignSelf: 'center' },
  flex: { flex: 1, minWidth: 0, gap: 3 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 54 },
  title: { fontWeight: '800', letterSpacing: -0.4 },
  target: { alignItems: 'center', justifyContent: 'center', width: 44, height: 44 },
  controls: { gap: 10, paddingTop: 4, paddingBottom: 12 },
  wideControls: { flexDirection: 'row', flexWrap: 'wrap' },
  rule: { width: '100%', flexDirection: 'row', alignItems: 'center', padding: 16, gap: 14, borderRadius: 20 },
  actions: { flexDirection: 'row', gap: 10 },
  wideActions: { flex: 2 },
  button: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 46, padding: 10, gap: 6, borderRadius: 23 },
  buttonText: { flexShrink: 1, fontWeight: '600', textAlign: 'center' },
  trackColumns: { justifyContent: 'space-between' },
  trackColumn: { width: '49%' },
  track: { height: ITEM_HEIGHT, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth },
  trackButton: { height: ITEM_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 12 },
  art: { width: 46, height: 46, borderRadius: 10 },
  name: { fontWeight: '500' },
  empty: { textAlign: 'center', padding: 28 },
})
