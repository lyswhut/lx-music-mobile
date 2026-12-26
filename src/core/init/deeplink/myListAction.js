import { LIST_IDS } from '@/config/constant'
import { getUserLists, getListMusics } from '@/utils/data'
import { playList } from '@/core/player/player'

export const handleMyListAction = async(action, { paths, data, index }) => {
  if (action !== 'play') return
  const key = data?.id ?? data?.name ?? paths?.[0]
  if (key == null) throw new Error('My list id or name missing')

  let listId
  if (key === LIST_IDS.DEFAULT || key === LIST_IDS.LOVE) {
    listId = key
  } else {
    const lists = await getUserLists()
    const target = lists.find(l => l.id == key || l.name === key)
    if (!target) throw new Error('My list not found: ' + key)
    listId = target.id
  }

  const musics = await getListMusics(listId)
  if (!musics.length) throw new Error('My list is empty: ' + listId)

  const startIndex = Math.max(0, Math.min(Number(index ?? 0) || 0, musics.length - 1))
  await playList(listId, startIndex)
}
