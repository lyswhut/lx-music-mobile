import { useState, useEffect } from 'react'
import { FlatList, View, TouchableOpacity, StyleSheet } from 'react-native'
import { getListMusics } from '@/core/list'
import { useMyList, useActiveListId } from '@/store/list/hook'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { similar } from '@/utils/common'
import { createStyle } from '@/utils/tools'
import { scaleSizeH } from '@/utils/pixelRatio'
import { Icon } from '@/components/common/Icon'
import Text from '@/components/common/Text'
import { searchLists, type SearchResult } from './search'

const height = scaleSizeH(52)

export default ({ keyword, all, onSelect }: {
  keyword: string
  all: boolean
  onSelect: (row: SearchResult, play: boolean) => void
}) => {
  const theme = useTheme()
  const t = useI18n()
  const lists = useMyList()
  const active = useActiveListId()
  const [result, setResult] = useState<Awaited<ReturnType<typeof searchLists>>>()
  const [revision, refresh] = useState(0)

  useEffect(() => {
    const update = (ids: string[]) => {
      if (all || ids.includes(active)) refresh(n => n + 1)
    }
    global.app_event.on('myListMusicUpdate', update)
    return () => { global.app_event.off('myListMusicUpdate', update) }
  }, [all, active])

  useEffect(() => {
    let cancelled = false
    setResult(undefined)
    const timer = setTimeout(() => {
      const targets = all ? [...lists] : [{ id: active, name: '' }]
      void searchLists(keyword, targets, getListMusics, () => cancelled, similar).then(data => {
        if (!cancelled) setResult(data)
      }).catch(() => {
        if (!cancelled) setResult({ rows: [], failed: true })
      })
    }, 200)
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [keyword, all, active, lists, revision])

  return (
    <View style={[StyleSheet.absoluteFill, { backgroundColor: theme['c-content-background'] }]}>
      {result?.failed ? <Text style={styles.notice}>{t('list_search_failed')}</Text> : null}
      <FlatList
        keyboardShouldPersistTaps="handled"
        data={result?.rows ?? []}
        keyExtractor={row => JSON.stringify([row.listId, row.song.id])}
        getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
        ListEmptyComponent={result?.failed ? null : <Text style={styles.notice} color={theme['c-font-label']}>
          {t(result ? 'list_no_results' : 'list_searching')}
        </Text>}
        renderItem={({ item }) => (
          <View style={{ ...styles.row, height }}>
            <TouchableOpacity style={styles.main} onPress={() => { onSelect(item, false) }}>
              <Text size={12} color={theme['c-300']} style={styles.index}>{item.index + 1}</Text>
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1}>{item.song.name}</Text>
                <Text numberOfLines={1} size={11} color={theme['c-font-label']}>
                  {[item.listName, item.song.singer, item.song.meta.albumName, item.song.source].filter(Boolean).join(' · ')}
                </Text>
              </View>
            </TouchableOpacity>
            <TouchableOpacity style={styles.play} onPress={() => { onSelect(item, true) }}
              accessibilityRole="button" accessibilityLabel={t('play') + ' ' + item.song.name}>
              <Icon name="play-outline" color={theme['c-button-font']} />
            </TouchableOpacity>
          </View>
        )}
      />
    </View>
  )
}

const styles = createStyle({
  row: { flexDirection: 'row' },
  main: { flexDirection: 'row', alignItems: 'center', flex: 1 },
  index: { minWidth: 40, paddingHorizontal: 4, textAlign: 'center' },
  play: { width: 48, justifyContent: 'center', alignItems: 'center' },
  notice: { padding: 16, textAlign: 'center' },
})
