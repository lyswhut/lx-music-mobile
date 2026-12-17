import { memo, useMemo } from 'react'
import { StyleSheet, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import CheckBox from '@/components/common/CheckBox'
import { useSettingValue } from '@/store/setting/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'
import { haptic } from '@/utils/haptics'

type GlassQuality = LX.AppSetting['common.glassQuality']

const setGlassQuality = (quality: GlassQuality) => {
  haptic.tick()
  updateSetting({ 'common.glassQuality': quality })
}

const Item = ({ id, name }: { id: GlassQuality, name: string }) => {
  const current = useSettingValue('common.glassQuality') ?? 'high'
  return <CheckBox marginBottom={3} check={current == id} label={name} onChange={() => { setGlassQuality(id) }} need />
}

export default memo(() => {
  const t = useI18n()
  const list = useMemo(() => ([
    { id: 'high', name: t('setting_basic_glass_quality_high') },
    { id: 'standard', name: t('setting_basic_glass_quality_standard') },
    { id: 'low', name: t('setting_basic_glass_quality_low') },
  ] as const), [t])

  return (
    <SubTitle title={t('setting_basic_glass_quality')}>
      <View style={styles.list}>
        {list.map(({ id, name }) => <Item name={name} id={id} key={id} />)}
      </View>
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  list: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
})
