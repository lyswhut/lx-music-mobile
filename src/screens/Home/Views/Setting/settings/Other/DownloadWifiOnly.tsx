import { memo } from 'react'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import CheckBoxItem from '../../components/CheckBoxItem'

export default memo(() => {
  const t = useI18n()
  const wifiOnly = useSettingValue('download.wifiOnly')

  return (
    <CheckBoxItem check={wifiOnly} label={t('download_wifi_only')}
      onChange={value => { updateSetting({ 'download.wifiOnly': value }) }} />
  )
})
