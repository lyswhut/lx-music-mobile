import { forwardRef, useImperativeHandle, useState } from 'react'
import MusicAddModal, { type MusicAddModalProps } from '../MusicAddModal/MusicAddModal'

interface SelectInfo {
  selectedList: LX.Music.MusicInfo[]
  listId: string
  isMove: boolean
}

export type { MusicAddModalProps }
export interface MusicMultiAddModalType {
  show: (info: SelectInfo) => void
}

export default forwardRef<MusicMultiAddModalType, MusicAddModalProps>(({ onAdded }, ref) => {
  const [selection, setSelection] = useState<SelectInfo>()
  useImperativeHandle(ref, () => ({
    show(info) {
      setSelection({ ...info, selectedList: [...info.selectedList] })
    },
  }), [])

  if (!selection?.selectedList.length) return null
  return <MusicAddModal batch songs={selection.selectedList} listId={selection.listId} isMove={selection.isMove}
    onAdded={onAdded} onClose={() => { setSelection(undefined) }} />
})
