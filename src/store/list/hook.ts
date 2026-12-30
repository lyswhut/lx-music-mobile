import { useEffect, useMemo, useState } from 'react'
import { useI18n } from '@/lang'
import state, { type InitState } from './state'
import { getListMusics } from '@/core/list'

// The legacy default list stays in sync and backup data only.
export const useMyList = () => {
  const t = useI18n()
  const [lists, setLists] = useState(state.userList)
  useEffect(() => {
    const update = () => { setLists([...state.userList]) }
    global.state_event.on('mylistUpdated', update)
    return () => { global.state_event.off('mylistUpdated', update) }
  }, [])
  return useMemo(() => {
    const love = { ...state.loveList, name: t('list_name_love') }
    return [love, ...lists] as const
  }, [lists, t])
}

export const useActiveListId = () => {
  const [id, setId] = useState(state.activeListId)

  useEffect(() => {
    global.state_event.on('mylistToggled', setId)
    return () => {
      global.state_event.off('mylistToggled', setId)
    }
  }, [])

  return id
}


export const useMusicList = (listId?: string) => {
  const [list, setList] = useState<LX.List.ListMusics>([])

  useEffect(() => {
    let current = true
    const handleToggle = (activeListId: string) => {
      if (!activeListId) return
      void getListMusics(activeListId).then((list) => {
        if (current) setList([...list])
      })
    }
    const handleChange = (ids: string[]) => {
      const id = listId ?? state.activeListId
      if (ids.includes(id)) handleToggle(id)
    }
    if (!listId) global.state_event.on('mylistToggled', handleToggle)
    global.app_event.on('myListMusicUpdate', handleChange)

    handleToggle(listId ?? state.activeListId)

    return () => {
      current = false
      if (!listId) global.state_event.off('mylistToggled', handleToggle)
      global.app_event.off('myListMusicUpdate', handleChange)
    }
  }, [listId])

  return list
}

export const useListFetching = (listId: string) => {
  const [fetching, setFetching] = useState(!!state.fetchingListStatus[listId])

  useEffect(() => {
    let prevStatus = state.fetchingListStatus[listId]
    const handleUpdate = (status: InitState['fetchingListStatus']) => {
      let currentStatus = status[listId]
      if (currentStatus == null || prevStatus == status[listId]) return
      setFetching(prevStatus = currentStatus)
    }
    global.state_event.on('fetchingListStatusUpdated', handleUpdate)
    return () => {
      global.state_event.off('fetchingListStatusUpdated', handleUpdate)
    }
  }, [listId])

  return fetching
}

