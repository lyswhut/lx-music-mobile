import { playList } from '@/core/player/player'
import { useMemo, useRef, useState, useEffect, useLayoutEffect, forwardRef, useImperativeHandle } from 'react'
import { FlatList, View, type NativeScrollEvent, type NativeSyntheticEvent, type FlatListProps } from 'react-native'

import listState from '@/store/list/state'
import playerState from '@/store/player/state'
import { getListPosition, getListPrevSelectId, saveListPosition } from '@/utils/data'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { setNavActiveId } from '@/core/common'
import { hasDownload, useDownloadedSongs } from '@/core/music/offline'
import FastScroller, { INDEX_MIN_TRACKS, INDEX_WIDTH } from '@/components/common/FastScroller'
import Text from '@/components/common/Text'
import SpringPressable from '@/components/common/SpringPressable'
import { getListMusics, setActiveList } from '@/core/list'
import { getListMusicSync } from '@/utils/listManage'
import ListItem, { ITEM_HEIGHT } from './ListItem'
import { handlePlayNext, searchListMusic } from './listAction'
import { createStyle, getRowInfo } from '@/utils/tools'
import { usePlayInfo, usePlayMusicInfo } from '@/store/player/hook'
import MultipleModeBar, { MULTI_SELECT_BAR_HEIGHT, useSongSelection } from '@/components/OnlineList/MultipleModeBar'
import { useDockInset } from '@/components/BottomDock'
import { useActiveListId } from '@/store/list/hook'
import { useSettingValue } from '@/store/setting/hook'

type FlatListType = FlatListProps<LX.Music.MusicInfo>

export interface ListProps {
  keyword: string
  onShowMenu: (musicInfo: LX.Music.MusicInfo, index: number, selectedList?: LX.Music.MusicInfo[]) => void
  onAdd: (songs: LX.Music.MusicInfo[]) => void
  onPlayLater: (song: LX.Music.MusicInfo) => void
  onRemove: (song: LX.Music.MusicInfo, selectedList?: LX.Music.MusicInfo[]) => void
}
export interface ListType {
  startSelection: (item: LX.Music.MusicInfo) => void
  exitSelection: () => boolean
  scrollToTop: () => void
}

const usePlayIndex = () => {
  const activeListId = useActiveListId()
  const playMusicInfo = usePlayMusicInfo()
  const playInfo = usePlayInfo()

  const playIndex = useMemo(() => {
    return playMusicInfo.listId == activeListId ? playInfo.playIndex : -1
  }, [activeListId, playInfo.playIndex, playMusicInfo.listId])

  return playIndex
}


const List = forwardRef<ListType, ListProps>(({ keyword, onShowMenu, onAdd, onRemove }, ref) => {
  const t = useI18n()
  const theme = useTheme()
  const flatListRef = useRef<FlatList>(null)
  const inset = useDockInset()
  const [currentList, setList] = useState(() => getListMusicSync(listState.activeListId))
  const listFirstScrollRef = useRef(false)
  const listOffset = useRef(0)
  const filtering = !!keyword
  const visible = useMemo(() => keyword ? searchListMusic(currentList, keyword) : currentList, [currentList, keyword])
  // Search ranks matches. Playback, the active row and menu actions use the original playlist positions.
  const positions = useMemo(() => filtering ? new Map(currentList.map((song, index) => [song.id, index])) : null, [currentList, filtering])
  const selection = useSongSelection(visible)
  const { ids, selected, exit } = selection
  const bottom = inset + (ids ? MULTI_SELECT_BAR_HEIGHT : 0)
  const indexed = visible.length >= INDEX_MIN_TRACKS
  useEffect(() => {
    if (!visible.length) exit()
  }, [exit, visible])
  useLayoutEffect(() => {
    flatListRef.current?.scrollToOffset({ offset: keyword ? 0 : listOffset.current, animated: false })
  }, [keyword])
  const currentListIdRef = useRef('')
  const activeIndex = usePlayIndex()
  // Subscribe once per list. Each visible row reads the download index via hasDownload.
  useDownloadedSongs()
  const rowInfo = useRef(getRowInfo())
  const isShowAlbumName = useSettingValue('list.isShowAlbumName')
  const isShowInterval = useSettingValue('list.isShowInterval')
  // console.log('render music list')

  useImperativeHandle(ref, () => ({
    startSelection: selection.longPress,
    exitSelection() {
      if (!ids) return false
      exit()
      return true
    },
    scrollToTop() {
      flatListRef.current?.scrollToOffset({
        offset: 0,
        animated: true,
      })
    },
  }))

  useEffect(() => {
    let updating = false
    let pendingJump = false
    const scrollToPlaying = (animated: boolean) => {
      const list = flatListRef.current
      const { playIndex } = playerState.playInfo
      if (playerState.playMusicInfo.listId != currentListIdRef.current ||
        !list?.props.data || playIndex < 0 || playIndex >= list.props.data.length) return false
      list.scrollToIndex({ index: Math.floor(playIndex / (rowInfo.current.rowNum ?? 1)), viewPosition: 0.3, animated })
      return true
    }
    const updateList = (id: string) => {
      if (currentListIdRef.current == id) return
      updating = true
      exit()
      setList(getListMusicSync(id))
      currentListIdRef.current = id
      void Promise.all([getListMusics(id), getListPosition(id)]).then(([list, position]) => {
        requestAnimationFrame(() => {
          if (currentListIdRef.current != id) return
          listOffset.current = position
          setList([...list])
          requestAnimationFrame(() => {
            if (currentListIdRef.current != id) return
            updating = false
            listFirstScrollRef.current = true
            if (pendingJump) {
              pendingJump = false
              if (scrollToPlaying(false)) return
            }
            flatListRef.current?.scrollToOffset({ offset: position, animated: false })
          })
        })
      })
    }
    const handleChange = (ids: string[]) => {
      if (!ids.includes(listState.activeListId)) return
      const id = listState.activeListId
      void getListMusics(id).then((list) => {
        if (currentListIdRef.current != id) return
        setList([...list])
      })
    }

    const handleJumpPosition = () => {
      const { listId } = playerState.playMusicInfo
      if (!listId) return
      if (listId != currentListIdRef.current || updating) {
        pendingJump = true
        if (listId != listState.activeListId) setActiveList(listId)
        else updateList(listId)
      } else {
        // The same event closes search. Wait for the full playlist to be rendered.
        requestAnimationFrame(() => { scrollToPlaying(true) })
      }
    }

    const scrollToTop = (tab: string) => {
      if (tab == 'nav_love') flatListRef.current?.scrollToOffset({ offset: 0, animated: true })
    }
    global.app_event.on('scrollToTopOrRefresh', scrollToTop)
    global.state_event.on('mylistToggled', updateList)
    global.app_event.on('myListMusicUpdate', handleChange)
    global.app_event.on('jumpListPosition', handleJumpPosition)

    const jump = global.lx.jumpMyListPosition
    global.lx.jumpMyListPosition = false
    if (jump && playerState.playMusicInfo.listId) {
      handleJumpPosition()
    } else if (listState.activeListId) {
      updateList(listState.activeListId)
    } else {
      void getListPrevSelectId().then(id => {
        if (!listState.activeListId) setActiveList(id)
      })
    }

    return () => {
      global.app_event.off('scrollToTopOrRefresh', scrollToTop)
      global.state_event.off('mylistToggled', updateList)
      global.app_event.off('myListMusicUpdate', handleChange)
      global.app_event.off('jumpListPosition', handleJumpPosition)
    }
  }, [exit])

  const handlePlay = (index: number) => {
    void playList(listState.activeListId, index)
  }

  const handlePress = (item: LX.Music.MusicInfo, index: number) => {
    if (ids) {
      selection.toggle(item)
      return
    }
    requestAnimationFrame(() => {
      if (!global.lx.homePagerIdle) return
      handlePlay(index)
    })
  }

  const handleScroll = ({ nativeEvent }: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (filtering) return
    listOffset.current = nativeEvent.contentOffset.y
    if (listFirstScrollRef.current) {
      listFirstScrollRef.current = false
      return
    }
    void saveListPosition(listState.activeListId, nativeEvent.contentOffset.y)
  }


  const renderItem: FlatListType['renderItem'] = ({ item, index }) => (
    <ListItem
      item={item}
      index={positions ? positions.get(item.id)! : index}
      activeIndex={activeIndex}
      onPress={handlePress}
      onLongPress={selection.longPress}
      onShowMenu={onShowMenu}
      onAdd={onAdd}
      onPlayLater={handlePlayNext}
      onRemove={onRemove}
      offline={item.source == 'local' || hasDownload(item.id)}
      checked={ids?.has(item.id)}
      rowInfo={rowInfo.current}
      isShowAlbumName={isShowAlbumName}
      isShowInterval={isShowInterval}
    />
  )
  const getkey: FlatListType['keyExtractor'] = item => item.id
  const getItemLayout: FlatListType['getItemLayout'] = (data, index) => {
    return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
  }

  return (
    <>
      <FlatList
        ref={flatListRef}
        onScroll={handleScroll}
        style={[styles.list, indexed && { marginRight: INDEX_WIDTH }]}
        contentContainerStyle={{ paddingBottom: bottom + 16 }}
        showsVerticalScrollIndicator={!indexed}
        keyboardShouldPersistTaps="handled"
        data={visible}
        ListEmptyComponent={filtering ? <View style={styles.empty}>
          <Text size={15} color={theme['c-700']}>{t('search_empty')}</Text>
        </View> : <View style={styles.empty}>
          <Text size={18} style={styles.heading}>{t('library_empty')}</Text>
          <Text size={14} color={theme['c-700']}>{t('library_add_tip')}</Text>
          <SpringPressable accessibilityRole="button" contentStyle={[styles.search, { backgroundColor: theme['c-primary-alpha-900'] }]}
            onPress={() => { setNavActiveId('nav_search') }}>
            <Text size={16} style={styles.heading} color={theme['c-primary']}>{t('nav_search')}</Text>
          </SpringPressable>
        </View>}
        maxToRenderPerBatch={4}
        numColumns={rowInfo.current.rowNum}
        horizontal={false}
        // updateCellsBatchingPeriod={80}
        windowSize={8}
        removeClippedSubviews={true}
        initialNumToRender={12}
        renderItem={renderItem}
        keyExtractor={getkey}
        extraData={activeIndex}
        getItemLayout={getItemLayout}
        onScrollToIndexFailed={({ index }) => {
          flatListRef.current?.scrollToOffset({ offset: index * ITEM_HEIGHT, animated: false })
        }}
      />
      {indexed && <FastScroller tracks={visible} bottom={bottom} onJump={trackIndex => {
        const index = Math.floor(trackIndex / (rowInfo.current.rowNum ?? 1))
        flatListRef.current?.scrollToIndex({ index, animated: false })
      }} />}
      {ids && <MultipleModeBar selection={selection}
        onAdd={() => { onAdd(selected) }}
        onRemove={listState.allList.some(list => list.id == currentListIdRef.current) ? () => { onRemove(selected[0], selected) } : undefined}
        onMore={() => { onShowMenu(selected[0], currentList.findIndex(item => item.id == selected[0].id), selected) }} />}
    </>
  )
})

const styles = createStyle({
  empty: { padding: 28, alignItems: 'center', gap: 10 },
  heading: { fontWeight: '600' },
  search: { paddingHorizontal: 30, minHeight: 48, justifyContent: 'center', borderRadius: 24, marginTop: 10 },
  container: {
    flex: 1,
  },
  list: {
    flexGrow: 1,
    flexShrink: 1,
  },
})

export default List
