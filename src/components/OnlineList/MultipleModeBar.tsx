import { createContext, type MutableRefObject, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useDockInset } from '@/components/BottomDock'
import Glass, { useGlassColors } from '@/components/common/Glass'
import Text from '@/components/common/Text'
import { downloadSongs } from '@/core/music/offline'
import { useI18n } from '@/lang'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { toast } from '@/utils/tools'

type Song = LX.Music.MusicInfo

// The home header is outside the pager. Its back button follows the active list's back handler.
export const SelectionBack = createContext<MutableRefObject<(() => void) | null> | null>(null)

export const useSongSelection = <T extends Song>(tracks: T[]) => {
  // null is normal mode. An empty set keeps the controls available after deselecting all.
  const [ids, setIds] = useState<Set<string> | null>(null)
  const anchor = useRef('')
  const exit = useCallback(() => { setIds(null) }, [])
  const selected = useMemo(() => {
    if (!ids) return []
    const songs = new Map<string, T>()
    for (const track of tracks) {
      if (ids.has(track.id)) songs.set(track.id, track)
    }
    return Array.from(songs.values())
  }, [ids, tracks])

  const toggle = (item: T) => {
    anchor.current = item.id
    setIds(prev => {
      const next = new Set(prev)
      if (!next.delete(item.id)) next.add(item.id)
      return next
    })
  }
  const longPress = useCallback((item: T) => {
    // A second long press selects a range without changing how ordinary taps work.
    const from = anchor.current
    anchor.current = item.id
    setIds(prev => {
      const start = prev?.has(from) ? tracks.findIndex(row => row.id == from) : -1
      if (start < 0) return new Set([item.id])
      const end = tracks.findIndex(row => row.id == item.id)
      const range = tracks.slice(Math.min(start, end), Math.max(start, end) + 1)
      return new Set(range.map(row => row.id))
    })
  }, [tracks])
  const all = !!ids && tracks.every(item => ids.has(item.id))
  const toggleAll = () => { setIds(new Set(all ? [] : tracks.map(item => item.id))) }
  return { ids, selected, all, toggle, toggleAll, longPress, exit }
}

export const SelectionMark = ({ checked }: { checked: boolean }) => {
  const { theme, accent: color } = useGlassColors()
  return (
    <View style={[styles.mark, { borderColor: checked ? color : theme['c-450'], backgroundColor: checked ? color : 'transparent' }]}>
      {checked && <View style={[styles.tick, { borderColor: theme.isDark ? '#202128' : '#fff' }]} />}
    </View>
  )
}

export const MULTI_SELECT_BAR_HEIGHT = 96

interface Props {
  selection: Pick<ReturnType<typeof useSongSelection>, 'selected' | 'all' | 'toggleAll' | 'exit'>
  onAdd: () => void
  onRemove?: () => void
  onMore: () => void
}

export default ({ selection: { selected, all, toggleAll, exit }, onAdd, onRemove, onMore }: Props) => {
  const t = useI18n()
  const { theme, accent, divider } = useGlassColors()
  const inset = useDockInset()
  const headerBack = useContext(SelectionBack)
  const disabled = !selected.length
  useBackHandler(useCallback(() => { exit(); return true }, [exit]))
  useEffect(() => {
    if (headerBack) headerBack.current = exit
    global.state_event.on('navActiveIdUpdated', exit)
    global.state_event.on('componentIdsUpdated', exit)
    return () => {
      if (headerBack) headerBack.current = null
      global.state_event.off('navActiveIdUpdated', exit)
      global.state_event.off('componentIdsUpdated', exit)
    }
  }, [exit, headerBack])

  const download = () => {
    exit()
    toast(t('music_saving'))
    void downloadSongs(selected).then(counts => { toast(t('list_selection_download_result', counts), 'long') })
  }
  return (
    <View style={[styles.bar, { bottom: inset + 4, backgroundColor: theme.isDark ? '#23242bec' : '#fbfbfdec' }]}>
      <Glass radius={22} variant="sheet" />
      <View style={styles.row}>
        <Text accessibilityLiveRegion="polite" numberOfLines={1} size={15} style={styles.count}>{t('list_selection_count', { num: selected.length })}</Text>
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={toggleAll}>
          <Text color={accent} size={14}>{t(all ? 'list_selection_none' : 'list_select_all')}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" style={styles.button} onPress={exit}>
          <Text size={14}>{t('list_selection_exit')}</Text>
        </TouchableOpacity>
      </View>
      <View style={[styles.row, styles.actions, { borderColor: divider, opacity: disabled ? 0.4 : 1 }]}>
        <TouchableOpacity accessibilityRole="button" disabled={disabled} style={styles.action} onPress={onAdd}>
          <MaterialIcons name="add" color={accent} size={21} />
          <Text numberOfLines={1} size={14} color={accent} style={styles.label}>{t('list_sheet_add')}</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" disabled={disabled} style={styles.action} onPress={download}>
          <MaterialIcons name="file-download" color={theme['c-font']} size={19} />
          <Text numberOfLines={1} size={14} style={styles.label}>{t('list_selection_download')}</Text>
        </TouchableOpacity>
        {onRemove && <TouchableOpacity accessibilityRole="button" disabled={disabled} style={styles.action} onPress={onRemove}>
          <Text numberOfLines={1} size={14} style={styles.label}>{t('list_remove')}</Text>
        </TouchableOpacity>}
        <TouchableOpacity accessibilityRole="button" accessibilityLabel={t('list_selection_more')} disabled={disabled}
          style={styles.button} onPress={onMore}>
          <MaterialIcons name="more-horiz" color={theme['c-font']} size={22} />
        </TouchableOpacity>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  bar: { position: 'absolute', left: 16, right: 16, borderRadius: 22, paddingHorizontal: 8, elevation: 6, shadowColor: '#332337' },
  row: { flexDirection: 'row', alignItems: 'center', height: 44 },
  count: { flex: 1, marginLeft: 10, fontWeight: '600' },
  actions: { borderTopWidth: StyleSheet.hairlineWidth },
  button: { minWidth: 44, paddingHorizontal: 10, height: 44, alignItems: 'center', justifyContent: 'center' },
  action: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', height: 44, gap: 3 },
  label: { flexShrink: 1, fontWeight: '500' },
  mark: { width: 21, height: 21, borderRadius: 11, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', marginHorizontal: 14 },
  tick: { width: 6, height: 11, borderRightWidth: 2, borderBottomWidth: 2, marginTop: -2, transform: [{ rotate: '45deg' }] },
})
