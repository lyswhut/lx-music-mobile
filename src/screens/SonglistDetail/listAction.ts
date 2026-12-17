import { createList, setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { getListDetail, getListDetailAll } from '@/core/songlist'
import { LIST_IDS } from '@/config/constant'
import settingState from '@/store/setting/state'
import listState from '@/store/list/state'
import syncSourceList from '@/core/syncSourceList'
import { confirmDialog, toMD5, toast } from '@/utils/tools'
import { type Source } from '@/store/songlist/state'

const getListId = (id: string, source: LX.OnlineSource) => `${source}__${id}`

export const handlePlay = async(id: string, source: Source, name: string, list?: LX.Music.MusicInfoOnline[], index?: number | 'shuffle') => {
  const listId = getListId(id, source)
  if (index == 'shuffle') {
    const tracks = await getListDetailAll(source, id)
    if (!tracks.length) return
    await setTempList(listId, [...tracks], name)
    return playList(LIST_IDS.TEMP, Math.floor(Math.random() * tracks.length))
  }
  let isPlayingList = false
  if (list && index != null && !settingState.setting['list.isClickPlayList']) {
    await setTempList(listId, [list[index]], name)
    return playList(LIST_IDS.TEMP, 0)
  }
  if (!list?.length) list = (await getListDetail(id, source, 1)).list
  if (list?.length) {
    await setTempList(listId, [...list], name)
    void playList(LIST_IDS.TEMP, index ?? 0)
    isPlayingList = true
  }
  const fullList = await getListDetailAll(source, id)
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

export const handleCollect = async(id: string, source: Source, name: string) => {
  const listId = getListId(id, source)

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

  const list = await getListDetailAll(source, id)
  await createList({
    name,
    id: `${source}_${toMD5(listId)}`,
    list,
    source,
    sourceListId: id,
  })
  toast(global.i18n.t('collect_success'))
}
