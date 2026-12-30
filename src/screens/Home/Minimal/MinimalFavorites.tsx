import { createElement, forwardRef, useCallback, useImperativeHandle, useMemo, useRef, useState, type ReactNode } from 'react'
import { Animated, FlatList, PanResponder, Platform, StyleSheet, useAnimatedValue, View, type ViewProps } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import BrandArtworkPlaceholder from '@/components/common/BrandArtworkPlaceholder'
import FilterTabs from '@/components/common/FilterTabs'
import Glass, { useGlassColors } from '@/components/common/Glass'
import '@/components/common/HorizontalRail'
import Input from '@/components/common/Input'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS, MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { playListById } from '@/core/player/player'
import { addTempPlayList } from '@/core/player/tempPlayList'
import { useI18n } from '@/lang'
import { useMusicList, useMyList } from '@/store/list/hook'
import { MOTION_SPRING } from '@/theme/motion'
import { getRandom } from '@/utils/common'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { matchesPinyinQuery } from '@/utils/pinyin'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import { handleRemove } from '../Views/Mylist/MusicList/listAction'
import { playCollection } from '../Views/TrackCollection'
import { GalleryHeader, TrackRow, type MinimalPageRef } from './MinimalDiscover'

interface Props {
  onSettings: () => void
  bottomInset: number
}

// HorizontalRail registers the native axis lock. Rows don't need a nested ScrollView.
const rowHost = Platform.OS == 'android' ? 'LXHorizontalRail' : View
const threshold = 64

const FavoriteRow = ({ listId, song, onPress }: { listId: string, song: LX.Music.MusicInfo, onPress: () => void }) => {
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const reduced = useReducedMotion()
  const offset = useAnimatedValue(0)
  const swipe = useCallback((action: 'next' | 'remove') => {
    if (action == 'next') {
      addTempPlayList([{ listId, musicInfo: song, isTop: true }])
      toast(`${t('swipe_play_next')} · ${song.name}`)
    } else handleRemove(listId, song, [], () => undefined)
  }, [listId, song, t])

  const pan = useMemo(() => {
    let origin = 0
    let armed = 0
    const move = (x: number) => {
      const dx = x - origin
      const direction = Math.abs(dx) >= threshold ? Math.sign(dx) : 0
      if (direction && direction != armed) haptic.tick()
      armed = direction
      offset.setValue(Math.sign(dx) * Math.min(Math.abs(dx), threshold + 12))
    }
    const reset = () => {
      armed = 0
      if (reduced) offset.setValue(0)
      else Animated.spring(offset, { ...MOTION_SPRING.snappy, toValue: 0 }).start()
    }
    return PanResponder.create({
      onStartShouldSetPanResponderCapture: ({ nativeEvent }) => {
        origin = nativeEvent.pageX
        return false
      },
      onMoveShouldSetPanResponderCapture: (_, { dx, dy, numberActiveTouches }) =>
        numberActiveTouches == 1 && Math.abs(dx) > Math.max(12, Math.abs(dy) * 1.5),
      onPanResponderGrant: ({ nativeEvent }) => { move(nativeEvent.pageX) },
      onPanResponderMove: ({ nativeEvent }) => { move(nativeEvent.pageX) },
      onPanResponderRelease: ({ nativeEvent }) => {
        move(nativeEvent.pageX)
        if (armed) swipe(armed > 0 ? 'next' : 'remove')
        reset()
      },
      onPanResponderTerminate: reset,
    })
  }, [offset, reduced, swipe])

  return createElement<ViewProps>(rowHost, { style: styles.row, ...pan.panHandlers },
    <Animated.View style={{ transform: [{ translateX: offset }] }}>
      <TrackRow song={song} onPress={onPress} />
      <View pointerEvents="none" importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={StyleSheet.absoluteFill}>
        <View style={[styles.hint, { left: -threshold, backgroundColor: theme['c-primary-alpha-900'] }]}>
          <AppIcon name="next" color={accent} size={22} />
          <Text size={11} color={accent}>{t('swipe_play_next')}</Text>
        </View>
        <View style={[styles.hint, styles.remove]}>
          <AppIcon name="minus" color={theme.isDark ? '#ff9a98' : '#b52b31'} size={22} />
          <Text size={11}>{t('swipe_remove')}</Text>
        </View>
      </View>
    </Animated.View>,
    <View accessible pointerEvents="none" style={StyleSheet.absoluteFill} accessibilityLabel={`${song.name} · ${t('now_actions')}`}
      accessibilityActions={[{ name: 'next', label: t('a11y_action_play_next') }, { name: 'remove', label: t('a11y_action_remove') }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        if (actionName == 'next' || actionName == 'remove') swipe(actionName)
      }} />,
  )
}

const Playlist = forwardRef<MinimalPageRef, Props & { listId: string, name: string, tabs: ReactNode }>(({
  listId, name, tabs, onSettings, bottomInset,
}, ref) => {
  const t = useI18n()
  const { theme, accent, primaryText, surface } = useGlassColors()
  const reduced = useReducedMotion()
  const { isTablet } = useResponsive()
  const columns = isTablet ? 2 : 1
  const list = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const tracks = useMusicList(listId)
  const [filter, setFilter] = useState('')
  const query = filter.trim()
  const visible = useMemo(() => query
    ? tracks.filter(song => matchesPinyinQuery(song.name, query) || matchesPinyinQuery(song.singer, query))
    : tracks, [tracks, query])
  useImperativeHandle(ref, () => ({
    scrollToTop: () => { list.current?.scrollToOffset({ offset: 0, animated: !reduced }) },
  }), [reduced])

  const play = (index: number) => {
    if (query) playCollection(`favorites__${listId}`, visible, index, name)
    else void playListById(listId, visible[index].id)
  }
  const playAll = (shuffle: boolean) => {
    updateSetting({ 'player.togglePlayMethod': shuffle ? MUSIC_TOGGLE_MODE.random : MUSIC_TOGGLE_MODE.list })
    play(shuffle ? getRandom(0, visible.length) : 0)
  }

  return (
    <FlatList key={columns} numColumns={columns} ref={list} data={visible} keyExtractor={song => song.id} showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomInset }}
      ListHeaderComponent={(
        <>
          <GalleryHeader title={t('minimal_tab_favorites')} caption={t('library_count', { n: tracks.length })} onSettings={onSettings} />
          {tabs}
          {tracks.length > 0 && (
            <View style={[styles.actions, isTablet && styles.tabletActions, !visible.length && styles.disabled]}>
              <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_all')} disabled={!visible.length} style={styles.flex}
                contentStyle={[styles.pill, { backgroundColor: accent }]} onPress={() => { playAll(false) }}>
                <AppIcon name="play" filled size={20} color={primaryText} />
                <Text numberOfLines={1} adjustsFontSizeToFit size={16} style={styles.label} color={primaryText}>{t('play_all')}</Text>
              </SpringPressable>
              <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_shuffle')} disabled={!visible.length} style={styles.flex}
                contentStyle={styles.pill} onPress={() => { playAll(true) }}>
                <Glass live variant="chip" radius={24} />
                <AppIcon name="shuffle" size={20} color={accent} />
                <Text numberOfLines={1} adjustsFontSizeToFit size={16} style={styles.label}>{t('play_shuffle')}</Text>
              </SpringPressable>
            </View>
          )}
          {(tracks.length > 12 || !!filter) && (
            <View style={[styles.filter, { backgroundColor: surface }]}>
              <AppIcon name="search" size={18} color={theme['c-650']} />
              <Input disableFullscreenUI value={filter} onChangeText={setFilter} returnKeyType="search" autoCorrect={false}
                accessibilityRole="search" accessibilityLabel={t('minimal_favorites_filter')}
                placeholder={t('minimal_favorites_filter')} placeholderTextColor={theme['c-650']} size={14} />
              {!!filter && <SpringPressable accessibilityRole="button" accessibilityLabel={t('search_clear')} hitSlop={10}
                onPress={() => { setFilter('') }}>
                <AppIcon name="close" size={18} color={theme['c-650']} />
              </SpringPressable>}
            </View>
          )}
        </>
      )}
      renderItem={({ item, index }) => {
        const row = <FavoriteRow listId={listId} song={item} onPress={() => { play(index) }} />
        return isTablet ? <View style={styles.column}>{row}</View> : row
      }}
      ListEmptyComponent={(
        <View style={styles.empty}>
          <BrandArtworkPlaceholder variant={query ? 'search' : 'playlist'} size={112} style={styles.art} />
          <Text size={18} style={styles.label}>{t(query ? 'search_empty' : listId == LIST_IDS.LOVE ? 'minimal_favorites_empty' : 'library_empty')}</Text>
          {!query && listId == LIST_IDS.LOVE && (
            <Text size={14} color={theme['c-650']} style={styles.description}>{t('minimal_favorites_empty_sub')}</Text>
          )}
        </View>
      )} />
  )
})

export default forwardRef<MinimalPageRef, Props>((props, ref) => {
  const [selected, setSelected] = useState<string>(LIST_IDS.LOVE)
  const lists = useMyList().map(({ id, name }) => ({
    action: id,
    label: id == LIST_IDS.LOVE && global.i18n.locale == 'zh_cn' ? '我喜欢' : name,
  }))
  const current = lists.find(list => list.action == selected) ?? lists[0]
  return <Playlist {...props} key={current.action} ref={ref} listId={current.action} name={current.label}
    tabs={lists.length > 1 && <FilterTabs compact items={lists} value={current.action} onChange={setSelected} />} />
})

const styles = StyleSheet.create({
  column: { width: '50%' },
  row: { overflow: 'hidden' },
  hint: { position: 'absolute', top: 6, bottom: 6, width: threshold, borderRadius: 22, alignItems: 'center', justifyContent: 'center', gap: 2 },
  remove: { right: -threshold, backgroundColor: '#e43c411f' },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: 12, paddingHorizontal: 24, paddingTop: 12, paddingBottom: 20 },
  tabletActions: { gap: 48 },
  disabled: { opacity: 0.45 },
  pill: { height: 48, borderRadius: 24, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingHorizontal: 8 },
  label: { fontWeight: '600', flexShrink: 1 },
  filter: { flexDirection: 'row', alignItems: 'center', height: 42, borderRadius: 21, gap: 4, marginHorizontal: 24, paddingHorizontal: 16, marginBottom: 14 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, paddingVertical: 40, gap: 10 },
  art: { borderRadius: 56, marginBottom: 12 },
  description: { textAlign: 'center', lineHeight: 22, maxWidth: 300 },
})
