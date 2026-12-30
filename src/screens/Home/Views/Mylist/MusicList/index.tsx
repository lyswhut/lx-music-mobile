import { useCallback, useEffect, useRef, useState } from 'react'

import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import Input from '@/components/common/Input'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { startTrackRadio } from '@/core/music/autoplay'
import { useI18n } from '@/lang'
import commonState from '@/store/common/state'
import { useActiveListId } from '@/store/list/hook'
import listState from '@/store/list/state'
import { usePlayMusicInfo } from '@/store/player/hook'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import ListMenu, { type ListMenuType, type SelectInfo } from './ListMenu'
import { clearMusicUrl, handleDislikeMusic, handlePlay, handlePlayLater, handleRemove, handleShare, handleShowMusicSourceDetail, handleUpdateMusicInfo, handleUpdateMusicPosition } from './listAction'
import List, { type ListType } from './List'
import ListMusicAdd, { type MusicAddModalType as ListMusicAddType } from '@/components/MusicAddModal'
import ListMusicMultiAdd, { type MusicMultiAddModalType as ListAddMultiType } from '@/components/MusicMultiAddModal'
import { createStyle } from '@/utils/tools'
import { View } from 'react-native'
import ActiveList from './ActiveList'
import MusicPositionModal, { type MusicPositionModalType } from './MusicPositionModal'
import MetadataEditModal, { type MetadataEditType, type MetadataEditProps } from '@/components/MetadataEditModal'
import MusicToggleModal, { type MusicToggleModalType } from './MusicToggleModal'


const LocatePlaying = ({ compact = false }: { compact?: boolean }) => {
  const t = useI18n()
  const { accent } = useGlassColors()
  const id = useActiveListId()
  const { listId } = usePlayMusicInfo()
  // ActiveList already has a locate button when the playing list is open.
  if (!listId || listId == LIST_IDS.DOWNLOAD || (!compact && listId == id)) return null
  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={t('queue_locate_current')}
      contentStyle={styles.locate} onPress={() => { global.app_event.jumpListPosition() }}>
      <AppIcon name="radio" size={20} color={accent} />
      {!compact && <Text size={14} color={accent}>{t('queue_locate_current')}</Text>}
    </SpringPressable>
  )
}

export default () => {
  const t = useI18n()
  const { theme, accent, surface } = useGlassColors()
  const [search, setSearch] = useState<string>()
  const searching = search != null
  const listRef = useRef<ListType>(null)
  const listMusicAddRef = useRef<ListMusicAddType>(null)
  const listMusicMultiAddRef = useRef<ListAddMultiType>(null)
  const musicPositionModalRef = useRef<MusicPositionModalType>(null)
  const metadataEditTypeRef = useRef<MetadataEditType>(null)
  const listMenuRef = useRef<ListMenuType>(null)
  const musicToggleModalRef = useRef<MusicToggleModalType>(null)
  const selectedInfoRef = useRef<SelectInfo>()
  // console.log('render index list')

  const exitSelection = useCallback(() => { listRef.current?.exitSelection() }, [])
  const hancelScrollToTop = useCallback(() => {
    listRef.current?.scrollToTop()
  }, [])

  const showMenu = useCallback((musicInfo: LX.Music.MusicInfo, index: number, selectedList: LX.Music.MusicInfo[] = []) => {
    listMenuRef.current?.show({
      musicInfo,
      index,
      listId: listState.activeListId,
      single: false,
      selectedList,
    })
  }, [])
  const changeSearch = useCallback((keyword?: string) => {
    exitSelection()
    setSearch(keyword)
  }, [exitSelection])
  const closeSearch = useCallback(() => { changeSearch() }, [changeSearch])
  useEffect(() => {
    if (!searching) return
    global.app_event.on('jumpListPosition', closeSearch)
    return () => { global.app_event.off('jumpListPosition', closeSearch) }
  }, [searching, closeSearch])
  useBackHandler(useCallback(() => {
    if (!searching || commonState.navActiveId != 'nav_love' || Object.keys(commonState.componentIds).length != 1) return false
    closeSearch()
    return true
  }, [searching, closeSearch]))

  const handleMoveMusic = useCallback((info: SelectInfo) => {
    if (info.selectedList.length) {
      listMusicMultiAddRef.current?.show({ selectedList: info.selectedList, listId: info.listId, isMove: true })
    } else {
      listMusicAddRef.current?.show({ musicInfo: info.musicInfo, listId: info.listId, isMove: true })
    }
  }, [])
  const handleEditMetadata = useCallback((info: SelectInfo) => {
    if (info.musicInfo.source != 'local') return
    selectedInfoRef.current = info
    metadataEditTypeRef.current?.show(info.musicInfo.meta.filePath)
  }, [])
  const handleUpdateMetadata = useCallback<MetadataEditProps['onUpdate']>((info) => {
    if (!selectedInfoRef.current || selectedInfoRef.current.musicInfo.source != 'local') return
    handleUpdateMusicInfo(selectedInfoRef.current.listId, selectedInfoRef.current.musicInfo, info)
  }, [])


  return (
    <View style={styles.container}>
      {searching
        ? <View style={styles.toolbar}>
            <View style={[styles.filter, { backgroundColor: surface }]}>
              <MaterialIcons name="search" size={20} color={theme['c-650']} />
              <Input autoFocus disableFullscreenUI value={search} onChangeText={changeSearch} clearBtn={!!search}
                placeholder={t('library_search_placeholder')} accessibilityLabel={t('library_search_placeholder')}
                placeholderTextColor={theme['c-650']} size={15} returnKeyType="search" />
            </View>
            <LocatePlaying compact />
            <SpringPressable accessibilityRole="button" contentStyle={styles.locate} onPress={closeSearch}>
              <Text color={accent}>{t('cancel')}</Text>
            </SpringPressable>
          </View>
        : <>
            <ActiveList onShowSearchBar={() => { changeSearch('') }} onScrollToTop={hancelScrollToTop} />
            <LocatePlaying />
          </>}
      <View style={{ flex: 1 }}>
        <List
          ref={listRef}
          keyword={search?.trim() ?? ''}
          onShowMenu={showMenu}
          onAdd={selectedList => listMusicMultiAddRef.current?.show({ selectedList, listId: listState.activeListId, isMove: false })}
          onPlayLater={song => { handlePlayLater(listState.activeListId, song, [], exitSelection) }}
          onRemove={(song, selectedList = []) => { handleRemove(listState.activeListId, song, selectedList, exitSelection) }}
        />
      </View>
      <ListMusicAdd ref={listMusicAddRef} onAdded={exitSelection} />
      <ListMusicMultiAdd ref={listMusicMultiAddRef} onAdded={exitSelection} />
      <MusicPositionModal ref={musicPositionModalRef}
        onUpdatePosition={(info, postion) => { handleUpdateMusicPosition(postion, info.listId, info.musicInfo, info.selectedList, exitSelection) }} />
      <ListMenu
        ref={listMenuRef}
        onSelect={info => listRef.current?.startSelection(info.musicInfo)}
        onPlay={info => { handlePlay(info.listId, info.index) }}
        onPlayLater={info => { handlePlayLater(info.listId, info.musicInfo, info.selectedList, exitSelection) }}
        onTrackRadio={info => { void startTrackRadio(info.musicInfo) }}
        onRemove={info => { handleRemove(info.listId, info.musicInfo, info.selectedList, exitSelection) }}
        onDislikeMusic={info => { void handleDislikeMusic(info.musicInfo) }}
        onCopyName={info => { handleShare(info.musicInfo) }}
        onMusicSourceDetail={info => { void handleShowMusicSourceDetail(info.musicInfo) }}
        onAdd={info => listMusicAddRef.current?.show({ musicInfo: info.musicInfo, listId: info.listId, isMove: false })}
        onMove={handleMoveMusic}
        onEditMetadata={handleEditMetadata}
        onChangePosition={info => musicPositionModalRef.current?.show(info)}
        onToggleSource={info => musicToggleModalRef.current?.show(info)}
        onRemoveCache={info => { void clearMusicUrl(info.musicInfo) }}
      />
      <MetadataEditModal
        ref={metadataEditTypeRef}
        onUpdate={handleUpdateMetadata}
      />
      <MusicToggleModal ref={musicToggleModalRef} />
    </View>
  )
}


const styles = createStyle({
  toolbar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 8, gap: 4 },
  filter: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: 12, borderRadius: 22 },
  locate: { minWidth: 44, minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  container: {
    flex: 1,
    flexDirection: 'column',
  },
})
