import { memo } from 'react'
import { Platform } from 'react-native'
import { useI18n } from '@/lang'
import Section from '../../components/Section'
import { sectionTitle, type AdvancedPanel } from '../../Vertical/sections'
import LyricDesktop from '../LyricDesktop'
import List from '../List'
import Search from '../Search'
import IsUseSystemFileSelector from '../Basic/IsUseSystemFileSelector'
import IsAlwaysKeepStatusbarHeight from '../Basic/IsAlwaysKeepStatusbarHeight'
import IsEnableAudioOffload from '../Player/IsEnableAudioOffload'
import IsAutoCleanPlayedList from '../Player/IsAutoCleanPlayedList'
import ShareType from '../Basic/ShareType'
import IsHomePageScroll from '../Basic/IsHomePageScroll'
import IsAllowProgressBarSeek from '../Basic/IsAllowProgressBarSeek'
import MetaCache from '../Other/MetaCache'
import Log from '../Other/Log'

export default memo(({ panel = 'system' }: { panel?: AdvancedPanel }) => {
  const t = useI18n()
  switch (panel) {
    case 'lyrics': return Platform.OS == 'android' ? <LyricDesktop /> : null
    case 'list': return <List />
    case 'search': return <Search />
    case 'maintenance': return (
      <Section title={sectionTitle(t, 'advanced', panel)}>
        <MetaCache />
        <Log />
      </Section>
    )
    case 'system': return (
      <Section title={sectionTitle(t, 'advanced', panel)}>
        <IsHomePageScroll />
        <IsAllowProgressBarSeek />
        {Platform.OS == 'android' && (
          <>
            <IsUseSystemFileSelector />
            <IsAlwaysKeepStatusbarHeight />
            <IsEnableAudioOffload />
          </>
        )}
        <IsAutoCleanPlayedList />
        <ShareType />
      </Section>
    )
  }
})
