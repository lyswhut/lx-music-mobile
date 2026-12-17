import { useEffect, useMemo, useRef, useState, forwardRef, useImperativeHandle } from 'react'
import { FlatList, type FlatListProps, RefreshControl, View } from 'react-native'

// import { useMusicList } from '@/store/list/hook'
import ListItem, { ITEM_HEIGHT } from './ListItem'
import { createStyle, getRowInfo, type RowInfoType } from '@/utils/tools'
import MultipleModeBar, { MULTI_SELECT_BAR_HEIGHT, useSongSelection } from './MultipleModeBar'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { useDockInset } from '@/components/BottomDock'
import BrandArtworkPlaceholder from '@/components/common/BrandArtworkPlaceholder'
import Text from '@/components/common/Text'
import { hasDownload, useDownloadedSongs } from '@/core/music/offline'
import { handlePlay } from './listAction'
import { useSettingValue } from '@/store/setting/hook'

type FlatListType = FlatListProps<LX.Music.MusicInfoOnline>

export type {
  RowInfoType,
}

export interface ListProps {
  onShowMenu: (musicInfo: LX.Music.MusicInfoOnline, index: number, selectedList?: LX.Music.MusicInfoOnline[]) => void
  onAdd: (songs: LX.Music.MusicInfoOnline[]) => void
  selectionHidden?: boolean
  onRefresh?: () => void
  onLoadMore?: () => void
  onPlayList?: (index: number) => void
  progressViewOffset?: number
  ListHeaderComponent?: FlatListType['ListEmptyComponent']
  checkHomePagerIdle: boolean
  rowType?: RowInfoType
  variant?: 'chart' | 'search' | 'best' | 'offline'
  renderAfterItem?: (index: number) => React.ReactNode
}
export interface ListType {
  setList: (list: LX.Music.MusicInfoOnline[], isAppend: boolean, showSource: boolean) => void
  startSelection: (item: LX.Music.MusicInfoOnline) => void
  exitSelection: () => boolean
  setStatus: (val: Status) => void
}
export type Status = 'loading' | 'refreshing' | 'end' | 'error' | 'idle'


const List = forwardRef<ListType, ListProps>(({
  onShowMenu,
  onAdd,
  selectionHidden,
  onRefresh,
  onLoadMore,
  onPlayList,
  progressViewOffset,
  ListHeaderComponent,
  checkHomePagerIdle,
  rowType,
  variant,
  renderAfterItem,
}, ref) => {
  const theme = useTheme()
  const inset = useDockInset()
  const flatListRef = useRef<FlatList>(null)
  const [currentList, setList] = useState<LX.Music.MusicInfoOnline[]>([])
  const downloadedSongs = useDownloadedSongs()
  const [showSource, setShowSource] = useState(false)
  const selection = useSongSelection(currentList)
  const { ids, selected, exit } = selection
  useEffect(() => {
    if (selectionHidden) exit()
  }, [exit, selectionHidden])
  const [status, setStatus] = useState<Status>(variant ? 'loading' : 'idle')
  const rowInfo = useRef(getRowInfo(rowType))
  const isShowAlbumName = useSettingValue('list.isShowAlbumName')
  const isShowInterval = useSettingValue('list.isShowInterval')
  // const currentListIdRef = useRef('')
  // console.log('render music list')

  useImperativeHandle(ref, () => ({
    setList(list, isAppend, showSource) {
      if (!list.length && currentList.length) flatListRef.current?.scrollToOffset({ offset: 0, animated: false })
      setList(list)
      setShowSource(showSource)
      if (!isAppend) exit()
    },
    startSelection: selection.longPress,
    exitSelection() {
      if (!ids) return false
      exit()
      return true
    },
    setStatus(val) {
      setStatus(val)
    },
  }))


  const handlePress = (item: LX.Music.MusicInfoOnline, index: number) => {
    if (ids) {
      selection.toggle(item)
      return
    }
    requestAnimationFrame(() => {
      if (checkHomePagerIdle && !global.lx.homePagerIdle) return
      if (onPlayList) onPlayList(index)
      else handlePlay(item, currentList)
    })
  }

  const handleLoadMore = () => {
    if (status != 'idle') return
    onLoadMore?.()
  }


  const renderItem: FlatListType['renderItem'] = ({ item, index }) => (
    <>
      <ListItem
        item={item}
        index={index}
        downloaded={hasDownload(item.id)}
        showSource={showSource}
        onPress={handlePress}
        onLongPress={selection.longPress}
        onShowMenu={onShowMenu}
        checked={ids?.has(item.id)}
        rowInfo={rowInfo.current}
        variant={variant}
        isShowAlbumName={isShowAlbumName}
        isShowInterval={isShowInterval}
      />
      {!ids && renderAfterItem?.(index)}
    </>
  )
  const getkey: FlatListType['keyExtractor'] = item => item.id
  const getItemLayout: FlatListType['getItemLayout'] = (data, index) => {
    return { length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index }
  }
  const refreshControl = useMemo(() => onRefresh && (
    <RefreshControl
      progressViewOffset={progressViewOffset}
      colors={[theme['c-primary']]}
      // progressBackgroundColor={theme.primary}
      refreshing={status == 'refreshing'}
      onRefresh={onRefresh} />
  ), [status, onRefresh, theme, progressViewOffset])
  const footerComponent = useMemo(() => {
    let label: FooterLabel
    switch (status) {
      case 'refreshing': return null
      case 'loading':
        label = 'list_loading'
        break
      case 'end':
        label = (variant == 'search' || variant == 'best') && !currentList.length ? 'search_empty' : 'list_end'
        break
      case 'error':
        label = 'list_error'
        break
      case 'idle':
        label = null
        break
    }
    return (
      <Footer label={label} onLoadMore={onLoadMore} />
    )
  }, [onLoadMore, status, variant, currentList.length])

  return (
    <>
      <FlatList
        ref={flatListRef}
        style={styles.list}
        contentContainerStyle={{ paddingBottom: inset + (ids ? MULTI_SELECT_BAR_HEIGHT : 0) }}
        data={currentList}
        extraData={downloadedSongs}
        numColumns={rowInfo.current.rowNum}
        horizontal={false}
        maxToRenderPerBatch={4}
        // updateCellsBatchingPeriod={80}
        windowSize={8}
        removeClippedSubviews={true}
        initialNumToRender={12}
        renderItem={renderItem}
        keyExtractor={getkey}
        getItemLayout={!!ListHeaderComponent || !!renderAfterItem ? undefined : getItemLayout}
        // onRefresh={onRefresh}
        // refreshing={refreshing}
        onEndReachedThreshold={0.5}
        onEndReached={handleLoadMore}
        progressViewOffset={progressViewOffset}
        ListHeaderComponent={ListHeaderComponent}
        refreshControl={refreshControl}
        ListFooterComponent={footerComponent}
      />
      {ids && <MultipleModeBar selection={selection}
        onAdd={() => { onAdd(selected) }}
        onMore={() => { onShowMenu(selected[0], currentList.findIndex(item => item.id == selected[0].id), selected) }} />}
    </>
  )
})

type FooterLabel = 'list_loading' | 'list_end' | 'list_error' | 'search_empty' | null
const Footer = ({ label, onLoadMore }: {
  label: FooterLabel
  onLoadMore?: () => void
}) => {
  const theme = useTheme()
  const t = useI18n()
  const handlePress = () => {
    if (label != 'list_error') return
    onLoadMore?.()
  }
  return (
    label
      ? (
          <View>
            {label == 'search_empty' && <BrandArtworkPlaceholder variant="search" size={96} style={styles.emptyArt} />}
            <Text onPress={handlePress} style={styles.footer} color={theme['c-font-label']}>{t(label)}</Text>
          </View>
        )
      : null
  )
}

const styles = createStyle({
  container: {
    flex: 1,
  },
  list: {
    flexGrow: 1,
    flexShrink: 1,
  },
  emptyArt: { alignSelf: 'center', marginTop: 32, borderRadius: 48 },
  footer: {
    textAlign: 'center',
    padding: 10,
  },
})

export default List
