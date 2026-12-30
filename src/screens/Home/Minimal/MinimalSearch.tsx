import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Keyboard, ScrollView, SectionList, StyleSheet, TouchableOpacity, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import Input, { type InputType } from '@/components/common/Input'
import { Skeleton } from '@/components/common/Skeleton'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { getList } from '@/core/hotSearch'
import { bestTracks, type Song } from '@/core/search/catalog'
import { search as searchMusic } from '@/core/search/music'
import { addHistoryWord, getSearchHistory } from '@/core/search/search'
import { useI18n } from '@/lang'
import { useStatusbarHeight } from '@/store/common/hook'
import music from '@/store/search/music/state'
import { useSettingValue } from '@/store/setting/hook'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import { filterLibrary, useLibraryTracks } from '../Views/Search/UnifiedResults'
import { playCollection } from '../Views/TrackCollection'
import { TrackRow } from './MinimalDiscover'

type Track = LX.Music.MusicInfo
type Status = 'loading' | 'idle' | 'end' | 'error'
interface TrackSection { key: string, title: string, data: Track[], tracks: Track[] }
interface Insets { paddingTop: number, paddingBottom: number }

const Suggestions = ({ insets, onSearch }: { insets: Insets, onSearch: (word: string) => void }) => {
  const t = useI18n()
  const { theme, surface } = useGlassColors()
  const showHot = useSettingValue('search.isShowHotSearch')
  const showHistory = useSettingValue('search.isShowHistorySearch')
  const [history, setHistory] = useState<string[]>([])
  const [hot, setHot] = useState<string[]>([])
  useEffect(() => {
    if (showHistory) void getSearchHistory().then(setHistory, () => { toast(t('load_failed')) })
    if (showHot) void getList('all').then(setHot)
  }, [showHistory, showHot, t])
  const recent = showHistory ? history : []
  const words = [...new Set([...recent.slice(0, 4), ...(showHot ? hot : []), ...recent.slice(4)])].slice(0, 8)

  return (
    <ScrollView keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      contentContainerStyle={[styles.empty, insets]}>
      <Text size={24} style={styles.prompt}>{t('minimal_search_empty')}</Text>
      <View style={styles.words}>
        {words.map(word => (
          <SpringPressable key={word} accessibilityRole="button" onPress={() => { onSearch(word) }}
            style={styles.word} contentStyle={[styles.chip, { backgroundColor: surface }]}>
            <Glass variant="chip" radius={21} />
            {recent.includes(word) && <AppIcon name="history" size={15} color={theme['c-600']} />}
            <Text size={15} numberOfLines={1} style={styles.label}>{word}</Text>
          </SpringPressable>
        ))}
      </View>
    </ScrollView>
  )
}

const LoadingRows = ({ more, isTablet }: { more: boolean, isTablet: boolean }) => (
  <View style={isTablet && styles.grid}>
    {Array.from({ length: (more ? 2 : 5) * (isTablet ? 2 : 1) }, (_, index) => (
      <View key={index} style={[styles.row, isTablet && styles.column]}>
        <Skeleton style={styles.art} />
        <View style={styles.lines}>
          <Skeleton style={[styles.line, { width: index % 2 ? '48%' : '65%' }]} />
          <Skeleton style={styles.subline} />
        </View>
      </View>
    ))}
  </View>
)

interface ResultsProps {
  query: string
  library: Track[]
  insets: Insets
}

const Results = ({ query, library, insets }: ResultsProps) => {
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const { isTablet } = useResponsive()
  const [tracks, setTracks] = useState<Song[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const { current: cursor } = useRef({ page: 1, pending: false })
  const load = useCallback(() => {
    if (cursor.pending) return
    cursor.pending = true
    setStatus('loading')
    const page = cursor.page
    // The unified search returns all pages so far, including previously loaded tracks.
    const show = (songs: Song[]) => { setTracks(bestTracks(songs)) }
    void searchMusic(query, page, 'all', page == 1 ? show : undefined).then(songs => {
      show(songs)
      cursor.pending = false
      cursor.page++
      setStatus(music.listInfos.all.maxPage > page ? 'idle' : 'end')
    }, () => {
      cursor.pending = false
      setStatus('error')
    })
  }, [query, cursor])
  useEffect(() => { if (query) load() }, [query, load])

  const sections = useMemo(() => {
    const items: TrackSection[] = []
    const addSection = (key: string, title: string, songs: Track[]) => {
      // SectionList virtualizes the first track of each row. Playback uses the full section.
      const data = isTablet ? songs.filter((_, index) => index % 2 == 0) : songs
      items.push({ key, title, data, tracks: songs })
    }
    if (library.length) addSection('search__library', t('minimal_search_in_favorites'), library)
    if (query) addSection('search', t('minimal_search_results'), tracks)
    return items
  }, [isTablet, library, query, t, tracks])
  let footer = null
  if (query && status == 'loading') footer = <LoadingRows more={!!tracks.length} isTablet={isTablet} />
  else if (status == 'error') {
    footer = <Text accessibilityRole="button" color={accent} style={styles.message} onPress={load}>{t('charts_retry')}</Text>
  } else if (status == 'end' && !tracks.length) {
    footer = <Text color={theme['c-font-label']} style={styles.message}>{t('search_empty')}</Text>
  }
  return (
    <SectionList<Track, TrackSection> sections={sections} keyExtractor={song => song.id}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      stickySectionHeadersEnabled={false} contentContainerStyle={insets}
      renderSectionHeader={({ section }) => <Text accessibilityRole="header" size={22} style={styles.title}>{section.title}</Text>}
      renderItem={({ item, index, section }) => {
        const renderTrack = (song: Track, position: number) => <TrackRow song={song} onPress={() => {
          Keyboard.dismiss()
          playCollection(section.key, section.tracks, position, section.title)
        }} />
        if (!isTablet) return renderTrack(item, index)
        const start = index * 2
        const next = section.tracks[start + 1]
        return (
          <View style={styles.grid}>
            <View style={styles.column}>{renderTrack(item, start)}</View>
            {next && <View style={styles.column}>{renderTrack(next, start + 1)}</View>}
          </View>
        )
      }}
      onEndReachedThreshold={0.5} onEndReached={status == 'idle' ? load : undefined}
      ListFooterComponent={footer} />
  )
}

export default ({ bottomInset }: { bottomInset: number }) => {
  const t = useI18n()
  const { theme } = useGlassColors()
  const top = useStatusbarHeight() + 12
  const insets = { paddingTop: top + 66, paddingBottom: bottomInset }
  const input = useRef<InputType>(null)
  const [text, setText] = useState('')
  const [query, setQuery] = useState('')
  const { saved } = useLibraryTracks()
  const term = text.trim()
  const library = useMemo(() => filterLibrary(saved, term), [saved, term])
  const edit = (value: string) => {
    setText(value)
    setQuery('')
  }
  const submit = useCallback((word: string) => {
    const keyword = word.trim()
    if (!keyword) return
    input.current?.blur()
    setText(keyword)
    setQuery(keyword)
    void addHistoryWord(keyword).catch(() => { toast(global.i18n.t('load_failed')) })
  }, [])
  useLayoutEffect(() => {
    global.app_event.on('searchKeyword', submit)
    return () => { global.app_event.off('searchKeyword', submit) }
  }, [submit])

  return (
    <View style={styles.page}>
      <Backdrop style={styles.page}>
        {!term ? <Suggestions insets={insets} onSearch={submit} />
          : query || library.length ? <Results key={query} query={query} library={library} insets={insets} />
            : <SpringPressable accessibilityRole="button" style={{ marginTop: insets.paddingTop }}
                contentStyle={styles.searchFor} onPress={() => { submit(term) }}>
                <AppIcon name="search" size={20} color={theme['c-650']} />
                <Text size={17} numberOfLines={1} style={styles.label}>{t('nav_search')} “{term}”</Text>
              </SpringPressable>}
      </Backdrop>
      <View style={[styles.field, { top }]}>
        <Glass radius={26} variant="bar" live />
        <TouchableOpacity style={styles.button} accessibilityRole="button" accessibilityLabel={t('nav_search')}
          onPress={() => { if (term) submit(term); else input.current?.focus() }}>
          <AppIcon name="search" color={theme['c-750']} size={23} />
        </TouchableOpacity>
        <Input ref={input} autoFocus disableFullscreenUI returnKeyType="search" size={17} style={styles.input}
          accessibilityRole="search" accessibilityLabel={t('minimal_search_placeholder')}
          placeholder={t('minimal_search_placeholder')} placeholderTextColor={theme['c-600']}
          value={text} onChangeText={edit} onSubmitEditing={({ nativeEvent }) => { submit(nativeEvent.text) }} />
        {!!text && <TouchableOpacity style={styles.button} accessibilityRole="button" accessibilityLabel={t('search_clear')}
          onPress={() => { edit(''); input.current?.focus() }}>
          <View style={[styles.clear, { backgroundColor: theme['c-600'] }]}>
            <AppIcon name="close" size={15} color={theme['c-content-background']} />
          </View>
        </TouchableOpacity>}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  field: {
    position: 'absolute',
    left: 24,
    right: 24,
    height: 52,
    borderRadius: 26,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 4,
    backgroundColor: '#ffffff01',
    elevation: 7,
    shadowColor: '#373743',
    shadowOffset: { width: 0, height: 5 },
    shadowOpacity: 0.14,
    shadowRadius: 14,
  },
  button: { width: 46, height: 52, justifyContent: 'center', alignItems: 'center' },
  input: { height: 52, paddingLeft: 0 },
  clear: { width: 20, height: 20, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  empty: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 24, gap: 26 },
  prompt: { fontWeight: '700', textAlign: 'center', letterSpacing: -0.5 },
  words: { maxWidth: 490, flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10 },
  word: { maxWidth: '100%' },
  chip: { minHeight: 42, borderRadius: 21, paddingHorizontal: 17, flexDirection: 'row', alignItems: 'center', gap: 6 },
  label: { flexShrink: 1, fontWeight: '500' },
  searchFor: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 30, gap: 12, minHeight: 54 },
  title: { marginHorizontal: 24, marginTop: 14, marginBottom: 10, fontWeight: '700', letterSpacing: -0.5 },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  column: { width: '50%' },
  row: { height: 72, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 14 },
  art: { width: 52, height: 52, borderRadius: 14 },
  lines: { flex: 1, gap: 9 },
  line: { height: 15 },
  subline: { height: 12, width: '36%' },
  message: { padding: 28, textAlign: 'center' },
})
