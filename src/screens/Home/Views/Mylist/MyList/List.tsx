import { memo, useEffect, useRef } from 'react'
import { FlatList, StyleSheet, TouchableOpacity, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Image from '@/components/common/Image'
import Loading from '@/components/common/Loading'
import Text from '@/components/common/Text'
import { LIST_SCROLL_POSITION_KEY } from '@/config/constant'
import { setActiveList } from '@/core/list'
import { useI18n } from '@/lang'
import { useActiveListId, useListFetching, useMusicList, useMyList } from '@/store/list/hook'
import { useTheme } from '@/store/theme/hook'
import { usePlaylistCover } from '@/core/playlistCover'
import { getListPosition, saveListPosition } from '@/utils/data'
import { scaleSizeH } from '@/utils/pixelRatio'
import type { ListMenuType } from './ListMenu'

const ITEM_HEIGHT = Math.max(68, scaleSizeH(68))

const ListItem = memo(({ item, index, active, onShowMenu }: {
  item: LX.List.MyListInfo
  index: number
  active: boolean
  onShowMenu: ListMenuType['show']
}) => {
  const theme = useTheme()
  const t = useI18n()
  const fetching = useListFetching(item.id)
  const tracks = useMusicList(item.id)
  const { art } = usePlaylistCover(item.id, tracks[0])

  return (
    <View style={[styles.row, active && { backgroundColor: theme['c-primary-alpha-900'] }]}>
      <TouchableOpacity style={styles.select} accessibilityRole="button" accessibilityState={{ selected: active }}
        onPress={() => {
          setActiveList(item.id)
          global.app_event.changeLoveListVisible(false)
        }}>
        <Image url={art} style={styles.cover} />
        <View style={styles.text}>
          <Text numberOfLines={1} size={16.5} color={active ? theme['c-primary'] : theme['c-font']}>{item.name}</Text>
          <Text numberOfLines={1} size={13.5} color={theme['c-650']}>{t('library_count', { n: tracks.length })}</Text>
        </View>
        {fetching
          ? <Loading color={theme['c-primary']} />
          : active && <MaterialIcons name="check" size={21} color={theme['c-primary']} />}
      </TouchableOpacity>
      <TouchableOpacity style={styles.more} accessibilityRole="button" accessibilityLabel={t('list_selection_more')}
        onPress={() => { onShowMenu({ listInfo: item, index }) }}>
        <MaterialIcons name="more-horiz" size={23} color={theme['c-font']} />
      </TouchableOpacity>
    </View>
  )
})

export default ({ onShowMenu }: { onShowMenu: ListMenuType['show'] }) => {
  const list = useRef<FlatList<LX.List.MyListInfo>>(null)
  const playlists = useMyList()
  const activeId = useActiveListId()
  useEffect(() => {
    void getListPosition(LIST_SCROLL_POSITION_KEY).then(offset => {
      list.current?.scrollToOffset({ offset, animated: false })
    })
  }, [])

  return (
    <FlatList
      ref={list}
      contentContainerStyle={styles.list}
      onScroll={({ nativeEvent }) => { void saveListPosition(LIST_SCROLL_POSITION_KEY, nativeEvent.contentOffset.y) }}
      data={playlists}
      keyExtractor={item => item.id}
      getItemLayout={(_, index) => ({ length: ITEM_HEIGHT, offset: ITEM_HEIGHT * index, index })}
      renderItem={({ item, index }) => <ListItem item={item} index={index} active={activeId == item.id} onShowMenu={onShowMenu} />}
    />
  )
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: 10, paddingBottom: 14 },
  row: { flexDirection: 'row', alignItems: 'center', height: ITEM_HEIGHT, borderRadius: 16, paddingLeft: 10 },
  select: { flex: 1, height: '100%', alignItems: 'center', flexDirection: 'row', gap: 12 },
  text: { flex: 1, gap: 2 },
  cover: { width: 46, height: 46, borderRadius: 8 },
  more: { width: 46, height: 48, alignItems: 'center', justifyContent: 'center' },
})
