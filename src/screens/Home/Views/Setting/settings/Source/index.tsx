import { memo } from 'react'
import { useI18n } from '@/lang'
import Section from '../../components/Section'
import Source from '../Basic/Source'

export default memo(() => {
  const t = useI18n()
  return (
    <Section title={t('setting_source')}>
      <Source />
    </Section>
  )
})
