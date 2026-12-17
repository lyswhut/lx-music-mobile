import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { FlatList, PanResponder, StyleSheet, Switch, TouchableOpacity, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import Image from '@/components/common/Image'
import Input, { type InputType } from '@/components/common/Input'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { addListMusics, createUserList, getListMusics, removeListMusics, updateListMusicPosition } from '@/core/list'
import { playListById, playNext, resetRandomNextMusicInfo, togglePlay } from '@/core/player/player'
import { updatePlayIndex } from '@/core/player/playInfo'
import { enqueueTracks } from '@/core/player/queue'
import { addTempPlayList, clearTempPlayeList, removeTempPlayList } from '@/core/player/tempPlayList'
import { showUndoSnackbar } from '@/core/undo'
import { useI18n } from '@/lang'
import listState from '@/store/list/state'
import playerActions from '@/store/player/action'
import { useIsPlay, usePlayInfo, usePlayMusicInfo } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useSettingValue } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { arrPushByPosition, dateFormat } from '@/utils'
import { haptic } from '@/utils/haptics'
import { getListMusicSync } from '@/utils/listManage'
import { confirmDialog, toast } from '@/utils/tools'

const rowHeight = 60
type QueueRow = 'later' | 'queue' | LX.Player.PlayMusicInfo | LX.Music.MusicInfo
interface Drag { from: number, to: number }

// The currently playing temporary song occupies a row but has no playlist position.
const withoutFixed = (index: number, fixed: number) => fixed >= 0 && index > fixed ? index - 1 : index

const DragHandle = ({ index, first, last, fixed, color, onDrag, onDrop }: {
  index: number
  first: number
  last: number
  fixed: number
  color: string
  onDrag: (drag: Drag | null) => void
  onDrop: (drag: Drag) => Promise<void>
}) => {
  const t = useI18n()
  const { panHandlers, cancel } = useMemo(() => {
    let timer: NodeJS.Timeout
    let drag: Drag | null = null
    const cancel = () => {
      clearTimeout(timer)
      if (drag) onDrag(null)
      drag = null
    }
    const pan = PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      // Let a normal swipe scroll the list until the long press takes effect.
      onShouldBlockNativeResponder: () => false,
      onPanResponderTerminationRequest: () => !drag,
      onPanResponderGrant: () => {
        timer = setTimeout(() => {
          drag = { from: index, to: index }
          onDrag(drag)
          haptic.tick()
        }, 320)
      },
      onPanResponderMove: (_, { dx, dy }) => {
        if (!drag) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) > 8) clearTimeout(timer)
          return
        }
        const to = Math.max(first, Math.min(last, index + Math.round(dy / rowHeight)))
        if (to == fixed || to == drag.to) return
        drag = { from: index, to }
        onDrag(drag)
        haptic.tick()
      },
      onPanResponderRelease: () => {
        if (drag && drag.from != drag.to) void onDrop(drag).finally(cancel)
        else cancel()
      },
      onPanResponderTerminate: cancel,
    })
    return { panHandlers: pan.panHandlers, cancel }
  }, [index, first, last, fixed, onDrag, onDrop])
  useEffect(() => cancel, [cancel])

  return (
    <View {...panHandlers} accessible accessibilityRole="adjustable" accessibilityLabel={t('change_position')}
      accessibilityHint={t('queue_drag_hint')} style={styles.action}
      accessibilityValue={{ min: 1, now: withoutFixed(index, fixed) - first + 1, max: withoutFixed(last + 1, fixed) - first }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent: { actionName } }) => {
        const step = actionName == 'increment' ? 1 : -1
        let to = index + step
        if (to == fixed) to += step
        if (to >= first && to <= last) void onDrop({ from: index, to })
      }}>
      <AppIcon name="drag" size={22} color={color} />
    </View>
  )
}

const getSong = (track: LX.Player.PlayMusic) => 'progress' in track ? track.metadata.musicInfo : track

const playLaterEntry = (entry: LX.Player.PlayMusicInfo) => {
  const index = playerState.tempPlayList.indexOf(entry)
  if (index < 0) return
  haptic.tick()
  if (index > 0) {
    const hasTrack = !!playerState.playMusicInfo.musicInfo
    removeTempPlayList(index)
    addTempPlayList([{ ...entry, isTop: true }])
    // Adding to an idle player already starts the first song.
    if (!hasTrack) return
  }
  void playNext()
}

export default memo(() => {
  const t = useI18n()
  const { theme, accent, chipBg, chipBorder } = useGlassColors()
  const ref = useRef<FlatList<QueueRow>>(null)
  const input = useRef<InputType>(null)
  const { playerListId, playerPlayIndex } = usePlayInfo()
  const { musicInfo, isTempPlay } = usePlayMusicInfo()
  const playing = useIsPlay()
  const autoplay = useSettingValue('player.isAutoplay')
  const [later, setLater] = useState(() => [...playerState.tempPlayList])
  const [list, setList] = useState(() => getListMusicSync(playerListId))
  const [preview, setPreview] = useState<{ source: QueueRow[], rows: QueueRow[], to: number } | null>(null)
  const [playlistName, setPlaylistName] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const editable = playerListId == LIST_IDS.LOVE || playerListId == LIST_IDS.TEMP || listState.userList.some(item => item.id == playerListId)

  // playNext consumes the temporary track, leaving playerPlayIndex at the last main track.
  const tempSong = isTempPlay && musicInfo ? getSong(musicInfo) : null
  const trackIndex = tempSong ? Math.min(playerPlayIndex + 1, list.length) : playerPlayIndex
  const queue = useMemo(() => {
    if (!tempSong) return list
    const tracks = [...list]
    tracks.splice(trackIndex, 0, tempSong)
    return tracks
  }, [list, tempSong, trackIndex])

  // Section titles and songs share one layout so Up Next never offsets a seek.
  const rows = useMemo<QueueRow[]>(() => {
    if (!later.length && !queue.length) return []
    return later.length ? ['later', ...later, 'queue', ...queue] : ['queue', ...queue]
  }, [later, queue])
  const headerIndex = later.length ? later.length + 1 : 0
  const currentIndex = trackIndex >= 0 && trackIndex < queue.length ? headerIndex + 1 + trackIndex : -1
  const fixed = tempSong ? currentIndex : -1
  const active = preview?.source === rows ? preview : null

  // Keep the original FlatList cells mounted while previewing the new order.
  const onDrag = useCallback((drag: Drag | null) => {
    if (!drag) {
      setPreview(null)
      return
    }
    const moved = [...rows]
    if (fixed >= 0) moved.splice(fixed, 1)
    const [item] = moved.splice(withoutFixed(drag.from, fixed), 1)
    moved.splice(withoutFixed(drag.to, fixed), 0, item)
    if (fixed >= 0) moved.splice(fixed, 0, rows[fixed])
    setPreview({ source: rows, rows: moved, to: drag.to })
  }, [rows, fixed])

  const onDrop = useCallback(async({ from, to }: Drag) => {
    if (from < headerIndex) {
      const entries = playerState.tempPlayList
      if (entries[from - 1] !== rows[from]) return
      const [entry] = entries.splice(from - 1, 1)
      entries.splice(to - 1, 0, entry)
      global.state_event.playTempPlayListChanged([...entries])
      return
    }
    if (!playerListId || playerState.playInfo.playerListId != playerListId) return
    const song = getListMusicSync(playerListId)[withoutFixed(from, fixed) - headerIndex - 1]
    if (song !== rows[from]) return
    resetRandomNextMusicInfo()
    try {
      await updateListMusicPosition(playerListId, withoutFixed(to, fixed) - headerIndex - 1, [song.id])
    } catch {
      toast(t('library_save_error'))
      if (playerState.playInfo.playerListId == playerListId) setList([...getListMusicSync(playerListId)])
    }
    if (playerState.playInfo.playerListId == playerListId) updatePlayIndex()
  }, [headerIndex, rows, playerListId, fixed, t])

  useEffect(() => {
    const update = (ids: string[]) => {
      if (playerListId && ids.includes(playerListId)) setList([...getListMusicSync(playerListId)])
    }
    setList(getListMusicSync(playerListId))
    global.app_event.on('myListMusicUpdate', update)
    global.state_event.on('playTempPlayListChanged', setLater)
    return () => {
      global.app_event.off('myListMusicUpdate', update)
      global.state_event.off('playTempPlayListChanged', setLater)
    }
  }, [playerListId])

  const locate = () => {
    if (currentIndex < 0 || currentIndex >= rows.length) return
    haptic.tick()
    ref.current?.scrollToIndex({ index: currentIndex, viewPosition: 0.45, viewOffset: rowHeight / 2, animated: true })
  }

  const clearLater = () => {
    const snapshot = playerState.tempPlayList.map(({ musicInfo, listId }) => ({ musicInfo, listId, isTop: true }))
    if (!snapshot.length) return
    haptic.confirm()
    clearTempPlayeList()
    showUndoSnackbar({
      message: t('undo_cleared_queue', { count: snapshot.length }),
      duration: 5000,
      // Restore the queue without starting playback if the player has since gone idle.
      onUndo: () => { enqueueTracks(snapshot) },
    })
  }

  const name = playlistName?.trim()
  const saveQueue = async() => {
    if (saving || !name) return
    const id = `userlist_${Date.now()}`
    const tracks = [...queue]
    arrPushByPosition(tracks, later.map(entry => getSong(entry.musicInfo)), trackIndex + 1)
    setSaving(true)
    try {
      if (listState.userList.some(item => item.name == name) && !await confirmDialog({ message: t('list_duplicate_tip') })) return
      await createUserList(listState.userList.length, [{ id, name, locationUpdateTime: null }])
      await addListMusics(id, tracks, settingState.setting['list.addMusicLocationType'])
    } catch {
      toast(t('library_save_error'))
      return
    } finally {
      setSaving(false)
    }
    setPlaylistName(null)
    haptic.confirm()
    toast(t('queue_saved_playlist', { name }))
  }

  const remove = async(item: LX.Player.PlayMusicInfo | LX.Music.MusicInfo) => {
    if ('musicInfo' in item) {
      const index = playerState.tempPlayList.indexOf(item)
      if (index >= 0) removeTempPlayList(index)
      return
    }
    if (!playerListId || playerListId != playerState.playInfo.playerListId || item.id == playerState.playMusicInfo.musicInfo?.id) return
    const anchor = isTempPlay && list[playerPlayIndex]
    resetRandomNextMusicInfo()
    try {
      await removeListMusics(playerListId, [item.id])
    } catch {
      toast(t('library_save_error'))
      return
    }
    // During temporary playback the list watcher only clamps the stored index.
    // Keep the same next song when an earlier row disappears.
    if (anchor && playerState.playMusicInfo.isTempPlay && playerState.playInfo.playerListId == playerListId) {
      const tracks = getListMusicSync(playerListId)
      const index = item.id == anchor.id
        ? (playerPlayIndex == 0 ? tracks.length : playerPlayIndex) - 1
        : tracks.findIndex(song => song.id == anchor.id)
      if (index != playerState.playInfo.playerPlayIndex) playerActions.updatePlayIndex(playerState.playInfo.playIndex, index)
    }
  }

  const toggleFavorite = async(song: LX.Music.MusicInfo) => {
    try {
      const favorite = (await getListMusics(LIST_IDS.LOVE)).some(track => track.id == song.id)
      if (favorite) await removeListMusics(LIST_IDS.LOVE, [song.id])
      else await addListMusics(LIST_IDS.LOVE, [song], settingState.setting['list.addMusicLocationType'])
      toast(`${t(favorite ? 'swipe_unfavorite' : 'collect_success')} · ${song.name}`)
    } catch {
      toast(t('library_save_error'))
    }
  }

  const chip = [styles.chip, { backgroundColor: chipBg, borderColor: chipBorder }]
  const laterHeader = (
    <View style={styles.header}>
      <Text accessibilityRole="header" size={18} style={styles.title}>{t('play_later')}</Text>
      <SpringPressable accessibilityRole="button" contentStyle={chip} onPress={clearLater}>
        <Text size={13} color={accent} style={styles.name}>{t('queue_clear_later')}</Text>
      </SpringPressable>
    </View>
  )
  const queueHeader = (
    <View style={styles.header}>
      <Glass variant="sheet" radius={16} />
      <Text accessibilityRole="header" size={18} style={styles.title}>{t('now_queue')}</Text>
      {later.length > 0 && <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_later')}
        contentStyle={chip} onPress={() => { ref.current?.scrollToOffset({ offset: 0, animated: true }) }}>
        <MaterialIcons name="playlist-play" size={20} color={accent} />
        <Text size={13} color={accent}>{later.length}</Text>
      </SpringPressable>}
      {currentIndex >= 0 && <SpringPressable accessibilityRole="button" accessibilityLabel={t('queue_locate_current')}
        contentStyle={chip} onPress={locate}>
        <MaterialIcons name="explore" size={19} color={accent} />
      </SpringPressable>}
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('queue_save_as_playlist')}
        disabled={saving} accessibilityState={{ busy: saving }} contentStyle={chip} onPress={() => {
          setPlaylistName(`${t('now_queue')} ${dateFormat(Date.now(), 'Y-M-D h:m:s')}`)
        }}>
        <MaterialIcons name="playlist-add" size={22} color={accent} />
      </SpringPressable>
    </View>
  )

  const queueList = (
    <FlatList<QueueRow>
      ref={ref}
      data={rows}
      scrollEnabled={!active}
      windowSize={5}
      maxToRenderPerBatch={6}
      keyExtractor={(item, index) => {
        if (typeof item == 'string') return item
        if ('musicInfo' in item) return `later_${index}_${item.musicInfo.id}`
        return tempSong && index == currentIndex ? 'current' : `track_${item.id}`
      }}
      contentContainerStyle={styles.content}
      ListEmptyComponent={<View style={styles.empty}>
        <MaterialIcons name="queue-music" size={36} color={theme['c-500']} />
        <Text size={15} color={theme['c-650']}>{t('now_queue_empty')}</Text>
      </View>}
      ListFooterComponent={<View style={styles.footer}>
        <AppIcon name="radio" size={22} color={autoplay ? accent : theme['c-600']} />
        <View style={styles.info}>
          <Text size={16} style={styles.name}>{t('autoplay_title')}</Text>
          <Text size={13} color={theme['c-650']}>{t('autoplay_desc')}</Text>
        </View>
        <Switch accessibilityLabel={t('autoplay_title')} value={autoplay} trackColor={{ true: accent }}
          onValueChange={value => { updateSetting({ 'player.isAutoplay': value }) }} />
      </View>}
      stickyHeaderIndices={rows.length ? [headerIndex] : []}
      initialScrollIndex={currentIndex < 0 ? 0 : Math.max(headerIndex, currentIndex - 2)}
      getItemLayout={(_, index) => ({ length: rowHeight, offset: index * rowHeight, index })}
      onScrollToIndexFailed={({ index }) => {
        ref.current?.scrollToOffset({ offset: Math.max(0, index - 1) * rowHeight, animated: true })
      }}
      renderItem={({ index }) => {
        const item = (active ? active.rows : rows)[index]
        if (item == 'later') return laterHeader
        if (item == 'queue') return queueHeader
        const upcoming = 'musicInfo' in item
        const song = upcoming ? getSong(item.musicInfo) : item
        const current = !upcoming && (tempSong ? index == currentIndex : musicInfo?.id == song.id)
        const movable = upcoming ? later.length > 1 : editable && list.length > 1 && index != fixed
        const removable = upcoming || (editable && !current && musicInfo?.id != song.id)
        const actions = []
        if (!current && (!upcoming || index > 1)) actions.push({ name: 'playNext', label: t('a11y_action_play_next') })
        if (playerListId != LIST_IDS.LOVE) actions.push({ name: 'toggleFavorite', label: t('a11y_action_toggle_favorite') })
        if (removable) actions.push({ name: 'remove', label: t('a11y_action_remove') })
        const dragging = index == active?.to
        return (
          <View style={[styles.row, (current || dragging) && styles.currentRow, (current || dragging) && {
            backgroundColor: dragging ? theme['c-primary-alpha-800'] : theme['c-primary-alpha-900'],
            borderColor: theme['c-primary-alpha-700'],
          }]}>
            <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected: current }}
              accessibilityActions={actions} onAccessibilityAction={({ nativeEvent: { actionName } }) => {
                if (actionName == 'playNext') {
                  if (upcoming) void onDrop({ from: index, to: 1 })
                  else addTempPlayList([{ musicInfo: song, listId: playerListId, isTop: true }])
                  toast(`${t('swipe_play_next')} · ${song.name}`)
                } else if (actionName == 'toggleFavorite') void toggleFavorite(song)
                else if (actionName == 'remove') void remove(item)
              }}
              activeOpacity={0.72} style={styles.track} onPress={() => {
                if (upcoming) playLaterEntry(item)
                else if (current) togglePlay()
                else void playListById(playerListId!, song.id)
              }}>
              <Image url={song.meta.picUrl} style={styles.art} />
              <View style={styles.info}>
                <Text numberOfLines={1} size={16} color={current ? accent : theme['c-font']} style={[styles.name, current && styles.currentName]}>{song.name}</Text>
                <Text numberOfLines={1} size={13} color={theme['c-650']}>{song.singer}</Text>
              </View>
              {current && <View style={[styles.playingBadge, { backgroundColor: theme['c-primary-alpha-800'] }]}>
                <PlayingIndicator playing={playing} color={accent} size={14} />
              </View>}
            </TouchableOpacity>
            {removable && (
              <TouchableOpacity accessibilityRole="button" style={styles.action}
                accessibilityLabel={`${t('queue_remove')} ${song.name}`} onPress={() => { void remove(item) }}>
                <MaterialIcons name="close" size={19} color={theme['c-600']} />
              </TouchableOpacity>
            )}
            {movable && <DragHandle index={index} first={upcoming ? 1 : headerIndex + 1}
              last={upcoming ? later.length : rows.length - 1} fixed={fixed}
              color={dragging ? accent : theme['c-600']} onDrag={onDrag} onDrop={onDrop} />}
          </View>
        )
      }}
    />
  )

  return (
    <>
      {queueList}
      {playlistName != null && (
        <GlassSheet title={t('queue_save_name_title')} onClose={() => { setPlaylistName(null) }}
          onShow={() => { input.current?.focus() }}
          action={<SpringPressable accessibilityRole="button" disabled={saving || !name}
            contentStyle={styles.action} onPress={() => { void saveQueue() }}>
            <Text size={16} color={saving || !name ? theme['c-500'] : accent} style={styles.name}>{t('metadata_edit_modal_confirm')}</Text>
          </SpringPressable>}>
          <View style={styles.form}>
            <Input ref={input} selectTextOnFocus maxLength={100} size={17} value={playlistName} editable={!saving}
              placeholder={t('queue_save_name_placeholder')} placeholderTextColor={theme['c-600']}
              onChangeText={setPlaylistName} returnKeyType="done" onSubmitEditing={() => { void saveQueue() }}
              style={[styles.field, { backgroundColor: chipBg }]} />
          </View>
        </GlassSheet>
      )}
    </>
  )
})

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingHorizontal: 14 },
  empty: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: 8 },
  header: { flexDirection: 'row', alignItems: 'center', height: rowHeight, gap: 8, paddingHorizontal: 10 },
  chip: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 38, minWidth: 40, paddingHorizontal: 10, gap: 4, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', alignItems: 'center', height: rowHeight, paddingHorizontal: 10, borderRadius: 16 },
  track: { flex: 1, height: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  currentRow: { borderWidth: StyleSheet.hairlineWidth },
  art: { width: 44, height: 44, borderRadius: 10 },
  info: { flex: 1, gap: 2 },
  title: { flex: 1, fontWeight: 'bold' },
  name: { fontWeight: '600' },
  currentName: { fontWeight: '700' },
  playingBadge: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  action: { minWidth: 44, minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  footer: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 10, paddingVertical: 16 },
  form: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 },
  field: { height: 50, borderRadius: 15, paddingHorizontal: 16 },
})
