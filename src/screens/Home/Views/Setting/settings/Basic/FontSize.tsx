import { memo } from 'react'

import { StyleSheet, View } from 'react-native'

import SubTitle from '../../components/SubTitle'
import CheckBox from '@/components/common/CheckBox'
import { useI18n } from '@/lang'
import { setFontSize } from '@/core/common'
import { useFontSize } from '@/store/common/hook'
import Text from '@/components/common/Text'
import { getTextSize } from '@/utils/pixelRatio'
import { useTheme } from '@/store/theme/hook'
import { usePlayMusicInfo } from '@/store/player/hook'
import AppIcon from '@/components/common/AppIcon'

const LIST = [
  {
    size: 0.8,
    name: 'setting_basic_font_size_80',
  },
  {
    size: 0.9,
    name: 'setting_basic_font_size_90',
  },
  {
    size: 1,
    name: 'setting_basic_font_size_100',
  },
  {
    size: 1.1,
    name: 'setting_basic_font_size_110',
  },
  {
    size: 1.2,
    name: 'setting_basic_font_size_120',
  },
  {
    size: 1.3,
    name: 'setting_basic_font_size_130',
  },
] as const

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const size = useFontSize()
  const { musicInfo } = usePlayMusicInfo()
  const track = musicInfo && 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
  const detailSize = getTextSize(13) * size

  return (
    <SubTitle title={t('setting_basic_font_size')}>
      <View style={[styles.preview, { backgroundColor: theme['c-primary-alpha-900'] }]}>
        <AppIcon name="music-note" size={24} color={theme['c-primary']} />
        <View style={styles.track}>
          <Text numberOfLines={1} style={{ fontSize: getTextSize(16) * size, fontWeight: '600' }}>
            {track ? track.name : t('setting_lyric_preview_line1')}
          </Text>
          <Text numberOfLines={1} style={{ fontSize: detailSize }} color={theme['c-650']}>{track ? track.singer : t('app_name')}</Text>
        </View>
        <Text style={{ fontSize: detailSize, fontVariant: ['tabular-nums'] }} color={theme['c-650']}>
          {track ? track.interval ?? '–:––' : '03:42'}
        </Text>
      </View>
      <View style={styles.list}>
        {LIST.map(item => <CheckBox key={item.size} marginRight={8} check={item.size == size} label={t(item.name)}
          onChange={() => { setFontSize(item.size) }} need />)}
      </View>
    </SubTitle>
  )
})

const styles = StyleSheet.create({
  preview: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, borderRadius: 14, marginBottom: 10 },
  track: { flex: 1, gap: 3 },
  list: { flexDirection: 'row', flexWrap: 'wrap' },
})
