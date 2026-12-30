import { useRef, forwardRef, useImperativeHandle } from 'react'
import { View } from 'react-native'
// import LoadingMask, { LoadingMaskType } from '@/components/common/LoadingMask'
import List, { type ListProps, type ListType, type Status, type RowInfoType } from './List'
import ListMenu, { type ListMenuType } from './ListMenu'
import ListMusicMultiAdd, { type MusicMultiAddModalType as ListAddMultiType } from '@/components/MusicMultiAddModal'
import ListMusicAdd, { type MusicAddModalType as ListMusicAddType } from '@/components/MusicAddModal'
import QuickToggleSourceModal, { type QuickToggleSourceModalType } from '@/components/QuickToggleSourceModal'
import { startTrackRadio } from '@/core/music/autoplay'
import { pop } from '@/navigation/utils'
import { useListInfo } from '@/screens/SonglistDetail/state'
import commonState from '@/store/common/state'
import { clearMusicUrl, handleDislikeMusic, handlePlay, handlePlayLater, handleShare, handleShowMusicSourceDetail } from './listAction'
import { createStyle } from '@/utils/tools'

export interface OnlineListProps {
  onRefresh?: ListProps['onRefresh']
  onLoadMore?: ListProps['onLoadMore']
  onPlayList?: ListProps['onPlayList']
  progressViewOffset?: ListProps['progressViewOffset']
  ListHeaderComponent?: ListProps['ListHeaderComponent']
  checkHomePagerIdle?: boolean
  rowType?: RowInfoType
  variant?: ListProps['variant']
  renderAfterItem?: ListProps['renderAfterItem']
  selectionHidden?: boolean
}
export interface OnlineListType {
  exitSelection: () => boolean
  setList: (list: LX.Music.MusicInfoOnline[], isAppend?: boolean, showSource?: boolean) => void
  setStatus: (val: Status) => void
}

export default forwardRef<OnlineListType, OnlineListProps>(({
  onRefresh,
  onLoadMore,
  onPlayList,
  progressViewOffset,
  ListHeaderComponent,
  checkHomePagerIdle = false,
  rowType,
  variant,
  renderAfterItem,
  selectionHidden,
}, ref) => {
  const listRef = useRef<ListType>(null)
  const listMusicAddRef = useRef<ListMusicAddType>(null)
  const listMusicMultiAddRef = useRef<ListAddMultiType>(null)
  const toggleSourceRef = useRef<QuickToggleSourceModalType>(null)
  const songlist = useListInfo()
  const listMenuRef = useRef<ListMenuType>(null)
  // const loadingMaskRef = useRef<LoadingMaskType>(null)

  useImperativeHandle(ref, () => ({
    setList(list, isAppend = false, showSource = false) {
      listRef.current?.setList(list, isAppend, showSource)
    },
    exitSelection: () => listRef.current!.exitSelection(),
    setStatus(val) {
      listRef.current?.setStatus(val)
    },
  }))

  const exitSelection = () => { listRef.current?.exitSelection() }

  const showMenu = (musicInfo: LX.Music.MusicInfoOnline, index: number, selectedList: LX.Music.MusicInfoOnline[] = []) => {
    listMenuRef.current?.show({
      musicInfo,
      index,
      single: false,
      selectedList,
    })
  }

  return (
    <View style={styles.container}>
      <View style={{ flex: 1 }}>
        <List
          ref={listRef}
          onShowMenu={showMenu}
          selectionHidden={selectionHidden}
          onAdd={selectedList => listMusicMultiAddRef.current?.show({ selectedList, listId: '', isMove: false })}
          onRefresh={onRefresh}
          onLoadMore={onLoadMore}
          onPlayList={onPlayList}
          progressViewOffset={progressViewOffset}
          ListHeaderComponent={ListHeaderComponent}
          checkHomePagerIdle={checkHomePagerIdle}
          rowType={rowType}
          variant={variant}
          renderAfterItem={renderAfterItem}
        />
      </View>
      <ListMusicAdd ref={listMusicAddRef} onAdded={exitSelection} />
      <ListMusicMultiAdd ref={listMusicMultiAddRef} onAdded={exitSelection} />
      <QuickToggleSourceModal ref={toggleSourceRef} />
      <ListMenu
        ref={listMenuRef}
        onSelect={info => listRef.current?.startSelection(info.musicInfo)}
        onPlay={info => { if (onPlayList) onPlayList(info.index); else handlePlay(info.musicInfo) }}
        onPlayLater={({ musicInfo, selectedList }) => {
          handlePlayLater(selectedList.length ? selectedList : [musicInfo])
          if (selectedList.length) exitSelection()
        }}
        onTrackRadio={({ musicInfo }) => { void startTrackRadio(musicInfo) }}
        onCopyName={info => { handleShare(info.musicInfo) }}
        onAdd={info => listMusicAddRef.current?.show({ musicInfo: info.musicInfo, listId: '', isMove: false })}
        onToggleSource={({ musicInfo }) => { toggleSourceRef.current!.show({ musicInfo }) }}
        onSearchSinger={({ musicInfo }) => {
          if (songlist.id) {
            global.app_event.searchFromSonglist(songlist)
            void pop(commonState.componentIds.songlistDetail!)
          }
          global.app_event.searchKeyword(musicInfo.singer)
        }}
        onMusicSourceDetail={info => { void handleShowMusicSourceDetail(info.musicInfo) }}
        onRemoveCache={info => { void clearMusicUrl(info.musicInfo) }}
        onDislikeMusic={info => { void handleDislikeMusic(info.musicInfo) }}
      />
      {/* <LoadingMask ref={loadingMaskRef} /> */}
    </View>
  )
})


const styles = createStyle({
  container: {
    flex: 1,
    overflow: 'hidden',
  },
  list: {
    flex: 1,
  },
  exitMultipleModeBtn: {
    height: 40,
  },
})
