import { useRef } from 'react'
import GlassSheet, { type GlassSheetType } from '@/components/common/GlassSheet'
import { useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'
import List, { type ListProps } from './List'

export default ({ onClose, activeTag, onTagChange }: ListProps & { onClose: () => void }) => {
  const t = useI18n()
  const sheet = useRef<GlassSheetType>(null)
  return (
    <GlassSheet ref={sheet} title={t('songlist_all_categories')} onClose={onClose}>
      <List activeTag={activeTag} onTagChange={tag => {
        sheet.current?.dismiss()
        if (activeTag == tag) return
        haptic.tick()
        onTagChange(tag)
      }} />
    </GlassSheet>
  )
}
