import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { View } from 'react-native'

import { SourcePicker } from '@/components/SourceSelector'
import BoardsList, { type BoardsListType, type BoardsListProps } from '../BoardsList'
import { createStyle } from '@/utils/tools'
import { handleCollect, handlePlay } from '../listAction'
import boardState from '@/store/leaderboard/state'
import { useTheme } from '@/store/theme/hook'
import { getBoardsList } from '@/core/leaderboard'

export interface LeftBarProps {
  onChangeList: (source: LX.OnlineSource, id: string) => void
}

export interface LeftBarType {
  setBound: (source: LX.OnlineSource, id: string) => void
}

export default forwardRef<LeftBarType, LeftBarProps>(({ onChangeList }, ref) => {
  const theme = useTheme()
  const [current, setCurrent] = useState<LX.OnlineSource>()
  const boardsListRef = useRef<BoardsListType>(null)
  const pending = useRef<LX.OnlineSource>()
  useImperativeHandle(ref, () => ({
    setBound(source, listId) {
      pending.current = source
      setCurrent(source)
      void getBoardsList(source).then(list => {
        if (pending.current == source) boardsListRef.current?.setList(list, listId)
      })
    },
  }), [])


  const onSourceChange = (source: LX.OnlineSource) => {
    pending.current = source
    void getBoardsList(source).then(list => {
      if (pending.current != source) return
      const id = list[0].id
      setCurrent(source)
      boardsListRef.current?.setList(list, id)
      onChangeList(source, id)
    })
  }
  const onBoundChange: BoardsListProps['onBoundChange'] = id => { onChangeList(current!, id) }
  const onPlay: BoardsListProps['onPlay'] = id => {
    const { list, id: activeId } = boardState.listDetailInfo
    void handlePlay(id, activeId == id ? list : undefined)
  }
  const onCollect: BoardsListProps['onCollect'] = (id, name) => { void handleCollect(id, name, current!) }

  return (
    <View style={[styles.container, { backgroundColor: theme.isDark ? '#ffffff0f' : '#76768010' }]}>
      <View style={styles.selector}>
        {current && <SourcePicker sources={boardState.sources} value={current} onChange={onSourceChange} />}
      </View>
      <BoardsList
        ref={boardsListRef}
        onBoundChange={onBoundChange}
        onPlay={onPlay}
        onCollect={onCollect}
      />
    </View>
  )
})

const styles = createStyle({
  container: {
    flexDirection: 'column',
    width: '27%',
    maxWidth: 236,
    minWidth: 132,
    marginHorizontal: 8,
    marginVertical: 6,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 24,
    overflow: 'hidden',
  },
  selector: {
    height: 48,
    flexDirection: 'row',
    justifyContent: 'center',
  },
})

