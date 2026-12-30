import { useContext, useEffect, useRef } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { SearchDock } from '@/components/BottomDock'
import SearchTipList, { type SearchTipListProps, type SearchTipListType } from '@/components/SearchTipList'
import Text from '@/components/common/Text'
import { useRecentTracks } from '@/core/player/recent'
import { useI18n } from '@/lang'
import searchState from '@/store/search/state'
import { useSettingValue } from '@/store/setting/hook'
import { useGlassColors } from '@/components/common/Glass'
import { useKeyboard } from '@/utils/hooks'
import musicSdk from '@/utils/musicSdk'

const rowHeight = 48
const stripItemWidth = 184
interface Props {
  keyword: string
  onSearch: (word: string) => void
  onFill: (word: string) => void
  onClose: () => void
}

export default ({ keyword, onSearch, onFill, onClose }: Props) => {
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const dock = useContext(SearchDock)
  const results = useRef<SearchTipListType<string>>(null)
  const history = useSettingValue('search.isShowHistorySearch')
  const recent = useRecentTracks()
  const { keyboardShown } = useKeyboard()
  const strip = !dock && keyboardShown
  const length = strip ? stripItemWidth : rowHeight
  const term = keyword.toLowerCase()
  useEffect(() => {
    if (!keyword) {
      results.current!.setList([])
      return
    }
    const words = [...(history ? searchState.historyList : []), ...recent.flatMap(song => [song.name, song.singer])]
    const local = words.filter(word => word.toLowerCase().includes(term)).slice(0, 3)
    const display = (online: string[]) => {
      const unique = new Map<string, string>()
      for (const word of [...local, ...online, keyword]) {
        if (typeof word == 'string' && word.trim()) unique.set(word.trim().toLowerCase(), word.trim())
      }
      results.current!.setList([...unique.values()].slice(0, 5))
    }
    display([])
    let active = true
    const timer = setTimeout(() => {
      void musicSdk.kw.tipSearch.search(keyword).then((list: string[]) => {
        if (active) display(list)
      }, () => { if (active) display([]) })
    }, 180)
    return () => {
      active = false
      clearTimeout(timer)
      musicSdk.kw.tipSearch.cancelTipSearch()
    }
  }, [keyword, term, history, recent])

  const renderItem: SearchTipListProps<string>['renderItem'] = ({ item, index }) => {
    const start = item.toLowerCase().indexOf(term)
    return (
      <View style={[styles.row, strip && styles.strip, index > 0 && {
        [strip ? 'borderLeftWidth' : 'borderTopWidth']: StyleSheet.hairlineWidth,
        borderColor: theme['c-150'],
      }]}>
        <Pressable style={styles.search} accessibilityRole="button" onPress={() => { onSearch(item) }}>
          <MaterialIcons name="search" size={19} color={theme['c-600']} />
          <Text size={16} numberOfLines={1} style={styles.word}>{start < 0 ? item : <>
            {item.slice(0, start)}
            <Text size={16} color={accent} style={styles.match}>{item.slice(start, start + keyword.length)}</Text>
            {item.slice(start + keyword.length)}
          </>}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={t('search_fill', { name: item })}
          style={styles.fill} onPress={() => { onFill(item) }}>
          <MaterialIcons name="north-west" size={19} color={theme['c-650']} />
        </Pressable>
      </View>
    )
  }
  return (
    <SearchTipList ref={results} anchor={dock ? 'bottom' : 'top'} bottomInset={dock?.tipInset} horizontal={strip} renderItem={renderItem}
      onPressBg={onClose} keyExtractor={item => item}
      getItemLayout={(_, index) => ({ length, offset: length * index, index })} />
  )
}

const styles = StyleSheet.create({
  row: { height: rowHeight, flexDirection: 'row', alignItems: 'center', marginLeft: 16, marginRight: 3 },
  strip: { width: stripItemWidth, height: 44, paddingLeft: 14, marginLeft: 0, marginRight: 0 },
  search: { flex: 1, height: '100%', flexDirection: 'row', gap: 10, alignItems: 'center' },
  word: { flex: 1 },
  match: { fontWeight: '700' },
  fill: { width: 46, height: '100%', justifyContent: 'center', alignItems: 'center' },
})
