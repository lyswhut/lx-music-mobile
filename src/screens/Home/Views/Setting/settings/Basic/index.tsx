import { memo } from 'react'
import { Platform } from 'react-native'

import Theme from '../Theme'
import MinimalMode from './MinimalMode'
import GlassQuality from './GlassQuality'
import Section from '../../components/Section'
import SubTitle from '../../components/SubTitle'
import Language from './Language'
import FontSize from './FontSize'
import IsShowLyric from '../LyricDesktop/IsShowLyric'
import { useI18n } from '@/lang/i18n'

export default memo(() => {
  const t = useI18n()

  return (
    <Section title={t('setting_appearance')}>
      <MinimalMode />
      <Theme />
      <GlassQuality />
      <Language />
      <FontSize />
      {Platform.OS == 'android' && (
        <SubTitle title={t('setting_lyric_desktop')}>
          <IsShowLyric />
        </SubTitle>
      )}
    </Section>
  )
})
