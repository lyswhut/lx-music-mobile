import { forwardRef } from 'react'
import { navigations } from '@/navigation'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'
import List, { type ListProps, type ListType } from './List'

export type SonglistProps = Omit<ListProps, 'onOpenDetail'>
export type SonglistType = ListType

const openDetail = (item: ListInfoItem) => {
  navigations.pushSonglistDetailScreen(commonState.componentIds.home!, item)
}

export default forwardRef<SonglistType, SonglistProps>((props, ref) => (
  <List ref={ref} {...props} onOpenDetail={openDetail} />
))
