import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { createStyle } from '@/utils/tools'
import { memo } from 'react'
import { View } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'


import CheckBoxItem from '../../components/CheckBoxItem'

export default memo(() => {
  const t = useI18n()
  const isFastToggleSource = useSettingValue('player.fastToggleSource')
  const setFastToggleSource = (isFastToggleSource: boolean) => {
    updateSetting({ 'player.fastToggleSource': isFastToggleSource })
  }

  return (
    <View style={styles.content}>
      <CheckBoxItem check={isFastToggleSource} label={t('setting_player_fast_toggle_source')} onChange={setFastToggleSource} />
    </View>
  )
})


const styles = createStyle({
  content: {
    marginTop: 5,
  },
})
