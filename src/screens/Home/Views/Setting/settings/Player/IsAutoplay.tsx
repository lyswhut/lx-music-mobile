import { memo } from 'react'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import CheckBoxItem from '../../components/CheckBoxItem'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const enabled = useSettingValue('player.isAutoplay')

  return (
    <CheckBoxItem check={enabled} marginBottom={5} onChange={value => { updateSetting({ 'player.isAutoplay': value }) }}>
      <Text>{t('autoplay_title')}</Text>
      <Text size={13} color={theme['c-650']}>{t('autoplay_desc')}</Text>
    </CheckBoxItem>
  )
})
