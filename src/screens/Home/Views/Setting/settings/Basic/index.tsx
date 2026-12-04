import { memo } from 'react'

import Theme from '../Theme'
import Section from '../../components/Section'
import Source from './Source'
import SourceName from './SourceName'
import Language from './Language'
import FontSize from './FontSize'
import ShareType from './ShareType'
import IsStartupAutoPlay from './IsStartupAutoPlay'
import IsStartupPushPlayDetailScreen from './IsStartupPushPlayDetailScreen'
import IsAutoHidePlayBar from './IsAutoHidePlayBar'
import IsHomePageScroll from './IsHomePageScroll'
import IsAllowProgressBarSeek from './IsAllowProgressBarSeek'
import IsUseSystemFileSelector from './IsUseSystemFileSelector'
import IsAlwaysKeepStatusbarHeight from './IsAlwaysKeepStatusbarHeight'
import IsShowBackBtn from './IsShowBackBtn'
import IsShowExitBtn from './IsShowExitBtn'
import DrawerLayoutPosition from './DrawerLayoutPosition'
import { useI18n } from '@/lang/i18n'
import WebDAV from './WebDAV'

export default memo(() => {
  const t = useI18n()

  return (
    <>
      <WebDAV />
      <Section title={t('setting_basic')}>
        <IsStartupAutoPlay />
        <IsStartupPushPlayDetailScreen />
        <IsShowBackBtn />
        <IsShowExitBtn />
        <IsAutoHidePlayBar />
        <IsHomePageScroll />
        <IsAllowProgressBarSeek />
        <IsUseSystemFileSelector />
        <IsAlwaysKeepStatusbarHeight />
        <Theme />
        <DrawerLayoutPosition />
        <Language />
        <FontSize />
        <ShareType />
        <Source />
        <SourceName />
      </Section>
    </>
  )
})
