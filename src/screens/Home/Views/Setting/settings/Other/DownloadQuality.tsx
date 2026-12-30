import { memo } from 'react'
import { StyleSheet, View } from 'react-native'
import CheckBox from '@/components/common/CheckBox'
import { updateSetting } from '@/core/common'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { haptic } from '@/utils/haptics'
import SubTitle from '../../components/SubTitle'

const qualities = ['follow', '128k', '320k', 'flac', 'flac24bit'] as const

export default memo(() => {
  const t = useI18n()
  const current = useSettingValue('download.quality')
  return (
    <SubTitle title={t('setting_download_quality')}>
      <View style={styles.list}>
        {qualities.map(quality => (
          <CheckBox key={quality} marginBottom={3} need check={current == quality}
            label={quality == 'follow' ? t('setting_download_quality_follow') : t(`play_quality_${quality}`)}
            onChange={() => {
              haptic.tick()
              updateSetting({ 'download.quality': quality })
            }} />
        ))}
      </View>
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  list: { flexDirection: 'row', flexWrap: 'wrap' },
})
