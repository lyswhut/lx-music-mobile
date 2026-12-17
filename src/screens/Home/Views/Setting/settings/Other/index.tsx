import { memo } from 'react'

import Section from '../../components/Section'
import DownloadQuality from './DownloadQuality'
import DownloadWifiOnly from './DownloadWifiOnly'
import MaxCache from '../Player/MaxCache'
import ResourceCache from './ResourceCache'
import DislikeList from './DislikeList'
import { useI18n } from '@/lang'

export default memo(() => {
  const t = useI18n()

  return (
    <Section title={t('setting_storage')}>
      <DownloadQuality />
      <DownloadWifiOnly />
      <MaxCache />
      <ResourceCache />
      <DislikeList />
    </Section>
  )
})
