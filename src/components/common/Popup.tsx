import { forwardRef, useImperativeHandle, useRef, useState, type ReactNode } from 'react'
import GlassSheet, { type GlassSheetType } from './GlassSheet'

export interface PopupProps {
  title: string
  children: ReactNode
}

export interface PopupType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<PopupType, PopupProps>(({ title, children }, ref) => {
  const [visible, setVisible] = useState(false)
  const sheet = useRef<GlassSheetType>(null)
  useImperativeHandle(ref, () => ({
    setVisible(show) {
      if (show) setVisible(true)
      else sheet.current?.dismiss()
    },
  }), [])

  return visible
    ? <GlassSheet ref={sheet} title={title} onClose={() => { setVisible(false) }}>{children}</GlassSheet>
    : null
})
