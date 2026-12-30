import { useCallback, useContext, useEffect, useLayoutEffect, useMemo, useReducer, useRef, useState } from 'react'
import { Image, StyleSheet, View } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { cardFadeImage, genresImage } from '@/resources/images'
import { SearchDock } from '@/components/BottomDock'
import { Backdrop } from '@/components/common/Glass'
import { type InputType } from '@/components/common/Input'
import { addHistoryWord, setSearchText } from '@/core/search/search'
import { screenNames } from '@/navigation'
import { useNavActiveId } from '@/store/common/hook'
import commonState from '@/store/common/state'
import searchState, { type SearchType } from '@/store/search/state'
import { useTheme } from '@/store/theme/hook'
import { useHorizontalMode } from '@/utils/hooks'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useResponsive } from '@/utils/responsive'
import HeaderBar, { FIELD_HEIGHT, TITLE_HEIGHT, TABS_HEIGHT } from './HeaderBar'
import { WideCatalog } from './Catalog'
import { filterLibrary, useLibraryTracks } from './UnifiedResults'
import TipList from './TipList'
import MusicList from './MusicList'
import BlankView from './BlankView'

let activeSearch: ((word: string) => void) | undefined
let pendingKeyword = ''
const handleExternalSearch = (word: string) => {
  if (activeSearch) activeSearch(word)
  else pendingKeyword = word
}
// Navigation can import this module while the event hub is still initializing.
setImmediate(() => { global.app_event.on('searchKeyword', handleExternalSearch) })

export default () => {
  const input = useRef<InputType>(null)
  const theme = useTheme()
  const { contentMaxWidth, gutter, isWide } = useResponsive()
  const Browse = isWide ? WideCatalog : BlankView
  const landscape = useHorizontalMode()
  const dock = useContext(SearchDock)
  const visible = useNavActiveId() == 'nav_search'
  const [inFront, setInFront] = useState(true)
  const [scrollRequest, scrollToTop] = useReducer((value: number) => value + 1, 0)
  const [query, setQuery] = useState(searchState.searchText)
  const [text, setText] = useState(query)
  const [editing, setEditing] = useState(!!dock && !query)
  const [type, setType] = useState<SearchType>('best')
  // Keep history above the categories while the empty search page slides away.
  const active = editing || !!text || (!!dock && !visible)
  const keyword = editing && visible ? text.trim() : ''
  const { all } = useLibraryTracks()
  const term = keyword || query
  const library = useMemo(() => filterLibrary(all, term), [all, term])
  const preview = !!keyword && !!library.length
  const showTitle = !active && !landscape && !query
  const showTabs = !!query && !keyword
  const top = (dock ? 0 : FIELD_HEIGHT) + (showTitle ? TITLE_HEIGHT : showTabs ? TABS_HEIGHT : 0)
  useEffect(() => {
    const screen = Navigation.events().registerComponentDidAppearListener(({ componentName }) => {
      setInFront(componentName == screenNames.HOME_SCREEN)
    })
    const scroll = (tab: string) => { if (tab == 'nav_search') scrollToTop() }
    global.app_event.on('scrollToTopOrRefresh', scroll)
    return () => {
      screen.remove()
      global.app_event.off('scrollToTopOrRefresh', scroll)
    }
  }, [])
  // Lay out the hot searches before the transition, then bring up the keyboard.
  const enteringEmpty = visible && !!dock && !text
  useLayoutEffect(() => {
    if (enteringEmpty) setEditing(true)
  }, [enteringEmpty])
  const ready = dock?.ready
  useEffect(() => {
    if (enteringEmpty && ready) input.current?.focus()
  }, [enteringEmpty, ready])

  const blur = useCallback(() => {
    input.current?.blur()
    setEditing(false)
  }, [])
  useEffect(() => {
    if (!visible) blur()
  }, [visible, blur])
  useBackHandler(useCallback(() => {
    if (!visible || !inFront || Object.keys(commonState.componentIds).length != 1) return false
    if (dock) dock.exit()
    else if (active) {
      blur()
      setSearchText('')
      setText('')
      setQuery('')
      setType('best')
    } else return false
    return true
  }, [active, blur, dock, inFront, visible]))

  const search = useCallback((word: string, genre = false) => {
    blur()
    setText(word)
    setQuery(word)
    setType(genre ? 'songlist' : 'best')
    setSearchText(genre ? '' : word)
    if (!genre) void addHistoryWord(word)
  }, [blur])
  useLayoutEffect(() => {
    activeSearch = search
    if (pendingKeyword) {
      search(pendingKeyword)
      pendingKeyword = ''
    }
    return () => { activeSearch = undefined }
  }, [search])

  const changeType = (type: SearchType) => {
    blur()
    setText(query)
    setType(type)
  }
  const changeText = (value: string) => {
    setText(value)
    if (!value) {
      setSearchText('')
      setType('best')
      setQuery('')
    }
  }

  return (
    <View style={[styles.page, styles.canvas, { maxWidth: contentMaxWidth }]}>
      <Backdrop style={[styles.page, type == 'music' && !preview && { paddingHorizontal: gutter - 20 }]}>
        <View pointerEvents="none" style={[styles.glow, { top: active || landscape ? 0 : 60 }]}>
          <Image source={genresImage} blurRadius={24} resizeMode="stretch"
            style={[styles.light, { opacity: theme.isDark ? 0.2 : 0.09 }]} />
          <Image source={cardFadeImage} resizeMode="stretch"
            style={[styles.fade, { tintColor: theme['c-content-background'] }]} />
        </View>
        {!query && !preview
          ? <Browse key={scrollRequest} top={top} source="all" editing={active} onSearch={search} onCategory={word => { search(word, true) }} />
          : <MusicList key={query} top={top} query={query} type={type} onType={changeType} scrollRequest={scrollRequest}
              library={library} preview={preview ? keyword : ''} onSubmit={search} editing={editing} />}
      </Backdrop>
      <HeaderBar suggesting={!!keyword} input={input} text={text} showTitle={showTitle} showTabs={showTabs} active={active} type={type} docked={!!dock}
        onType={changeType} onChange={changeText} onSearch={search}
        onFocus={() => { setEditing(true) }}
        onBlur={() => { setEditing(false) }} />
      {!preview && <View pointerEvents="box-none" style={[styles.tips, { top: dock ? 0 : FIELD_HEIGHT }]}>
        <TipList keyword={keyword} onSearch={search} onFill={changeText} onClose={blur} />
      </View>}
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  canvas: { width: '100%', alignSelf: 'center' },
  tips: { ...StyleSheet.absoluteFillObject, zIndex: 4 },
  glow: { position: 'absolute', left: 0, right: 0, height: 65, overflow: 'hidden' },
  light: { width: '100%', height: '250%' },
  fade: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
})
