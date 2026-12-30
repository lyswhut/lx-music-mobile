import { forwardRef, useImperativeHandle, useState } from 'react'
import MusicAddModal, { type MusicAddModalProps } from './MusicAddModal'

interface SelectInfo {
  musicInfo: LX.Music.MusicInfo | null
  listId: string
  isMove: boolean
}

export type { MusicAddModalProps }
export interface MusicAddModalType {
  show: (info: SelectInfo) => void
}

export default forwardRef<MusicAddModalType, MusicAddModalProps>(({ onAdded }, ref) => {
  const [selection, setSelection] = useState<SelectInfo>()
  useImperativeHandle(ref, () => ({ show: setSelection }), [])

  if (!selection?.musicInfo) return null
  return <MusicAddModal songs={[selection.musicInfo]} listId={selection.listId} isMove={selection.isMove}
    onAdded={onAdded} onClose={() => { setSelection(undefined) }} />
})
