import { useState } from 'react'
import GlassSheet from '@/components/common/GlassSheet'
import { addListMusics, createUserList, getListMusics, moveListMusics } from '@/core/list'
import { useI18n } from '@/lang'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'
import { confirmDialog, toast } from '@/utils/tools'
import CreateUserList from './CreateUserList'
import List from './List'
import Title from './Title'

export interface MusicAddModalProps {
  onAdded?: () => void
}

interface Props extends MusicAddModalProps {
  songs: LX.Music.MusicInfo[]
  batch?: boolean
  listId: string
  isMove: boolean
  onClose: () => void
}

export default ({ songs, batch, listId, isMove, onAdded, onClose }: Props) => {
  const t = useI18n()
  const [creating, setCreating] = useState(false)
  const [saving, setSaving] = useState(false)
  const song = batch ? undefined : songs[0]

  const save = async(target: { id: string } | { name: string }) => {
    if (saving) return
    setSaving(true)
    let result: string
    try {
      let id: string
      if ('name' in target) {
        const { name } = target
        if (listState.userList.some(list => list.name == name) && !await confirmDialog({ message: t('list_duplicate_tip') })) return
        id = `userlist_${Date.now()}`
        await createUserList(listState.userList.length, [{ id, name, locationUpdateTime: null }])
        setCreating(false)
      } else {
        id = target.id
        if (song && (await getListMusics(id)).some(item => item.id == song.id)) {
          toast(isMove ? t('list_edit_action_tip_exist') : t('list_sheet_result', { added: 0, existing: 1 }))
          return
        }
      }

      const location = settingState.setting['list.addMusicLocationType']
      if (isMove) {
        await moveListMusics(listId, id, songs, location)
        result = t('list_edit_action_tip_move_success')
      } else {
        const added = await addListMusics(id, songs, location)
        result = t('list_sheet_result', { added, existing: songs.length - added })
      }
    } catch {
      toast(t(isMove ? 'list_edit_action_tip_move_failed' : 'list_edit_action_tip_add_failed'))
      return
    } finally {
      setSaving(false)
    }
    onClose()
    onAdded?.()
    toast(result)
  }

  return (
    <GlassSheet title={t(isMove ? 'list_sheet_move' : 'list_sheet_add')} onClose={onClose}>
      <Title song={song} count={songs.length} />
      {creating
        ? <CreateUserList isMove={isMove} saving={saving} onCancel={() => { setCreating(false) }}
            onSubmit={name => { void save({ name }) }} />
        : <List song={song} excludeId={isMove || batch ? listId : ''} saving={saving}
            onSelect={id => { void save({ id }) }} onCreate={() => { setCreating(true) }} />}
    </GlassSheet>
  )
}
