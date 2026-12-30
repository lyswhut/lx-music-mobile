import { createList, setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { getListDetail, getListDetailAll } from '@/core/leaderboard'
import { LIST_IDS } from '@/config/constant'
import leaderboardState from '@/store/leaderboard/state'
import settingState from '@/store/setting/state'
import listState from '@/store/list/state'
import syncSourceList from '@/core/syncSourceList'
import { confirmDialog, toMD5, toast } from '@/utils/tools'


const getListId = (id: string) => `board__${id}`

export const handlePlay = async(id: string, list?: LX.Music.MusicInfoOnline[], index?: number) => {
  let isPlayingList = false
  // console.log(list)
  const listId = getListId(id)
  const info = leaderboardState.boards[id.split('__')[0] as LX.OnlineSource]
  const name = info?.list.find(board => board.id == id)?.name
  if (list && index != null && !settingState.setting['list.isClickPlayList']) {
    await setTempList(listId, [list[index]], name)
    return playList(LIST_IDS.TEMP, 0)
  }
  if (!list?.length) list = (await getListDetail(id, 1)).list
  if (list?.length) {
    await setTempList(listId, [...list], name)
    void playList(LIST_IDS.TEMP, index ?? 0)
    isPlayingList = true
  }
  const fullList = await getListDetailAll(id)
  if (!fullList.length) return
  if (isPlayingList) {
    if (listState.tempListMeta.id == listId) {
      await setTempList(listId, [...fullList], name)
    }
  } else {
    await setTempList(listId, [...fullList], name)
    void playList(LIST_IDS.TEMP, index ?? 0)
  }
}

export const handleCollect = async(id: string, name: string, source: LX.OnlineSource) => {
  const listId = getListId(id)
  const targetList = listState.userList.find(l => l.sourceListId == listId)
  if (targetList) {
    const confirm = await confirmDialog({
      message: global.i18n.t('duplicate_list_tip', { name: targetList.name }),
      cancelButtonText: global.i18n.t('list_import_part_button_cancel'),
      confirmButtonText: global.i18n.t('confirm_button_text'),
    })
    if (!confirm) return
    void syncSourceList(targetList)
    return
  }

  const list = await getListDetailAll(id)
  await createList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: listId,
  })
  toast(global.i18n.t('collect_success'))
}
