import { LIST_IDS, MUSIC_TOGGLE_MODE_LIST } from '@/config/constant'
import { getUserLists, getListMusics } from '@/utils/listManage'
import { playList } from '@/core/player/player'
import settingState from '@/store/setting/state'
import settingActions from '@/store/setting/action'

export const handleMyListAction = async(action, { paths, data, index, mode }) => {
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

  const originalMode = settingState.setting['player.togglePlayMethod']
  if (mode && MUSIC_TOGGLE_MODE_LIST.includes(mode) && mode !== originalMode) {
    // 仅覆盖本次播放的列表，不持久化；切到其他列表时自动恢复
    settingActions.updateSetting({ 'player.togglePlayMethod': mode })
    const restorePlayMode = (playInfo) => {
      if (playInfo.playerListId === listId) return
      global.state_event.off('playInfoChanged', restorePlayMode)
      settingActions.updateSetting({ 'player.togglePlayMethod': originalMode })
    }
    global.state_event.on('playInfoChanged', restorePlayMode)
  }

  const startIndex = Math.max(0, Math.min(Math.floor(Number(index ?? 0) || 0), musics.length - 1))
  await playList(listId, startIndex)
}
