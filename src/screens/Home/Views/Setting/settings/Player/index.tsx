import { memo, useState } from 'react'
import { Platform, StyleSheet, View } from 'react-native'
import Slider from '@react-native-community/slider'
import FilterTabs from '@/components/common/FilterTabs'
import { useGlassColors } from '@/components/common/Glass'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import { setSpText } from '@/utils/pixelRatio'

import Section from '../../components/Section'
import IsSavePlayTime from './IsSavePlayTime'
import PlayHighQuality from './PlayHighQuality'
import IsAutoplay from './IsAutoplay'
import IsHandleAudioFocus from './IsHandleAudioFocus'
import IsEnableAudioFade from './IsEnableAudioFade'
import LoudnessNorm from './LoudnessNorm'
import DeviceProfiles from './DeviceProfiles'
import DrivingModeSetting from './DrivingModeSetting'
import IsShowBluetoothLyric from './IsShowBluetoothLyric'
import IsShowBluetoothFullLyric from './IsShowBluetoothFullLyric'
import IsShowNotificationImage from './IsShowNotificationImage'
import IsShowLyricTranslation from './IsShowLyricTranslation'
import IsShowLyricRoma from './IsShowLyricRoma'
import IsS2T from './IsS2T'
import { useI18n } from '@/lang'
import { sectionTitle } from '../../Vertical/sections'

const alignments = ['left', 'center', 'right'] as const

const LyricPreview = memo(() => {
  const t = useI18n()
  const { theme, accent, surface } = useGlassColors()
  const fontSize = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const textAlign = useSettingValue('playDetail.style.align')
  const [draft, setDraft] = useState<number | null>(null)
  const size = (draft ?? fontSize) / 10
  const line = [styles.line, { textAlign, lineHeight: setSpText(size) * 1.46 }]

  return (
    <View style={[styles.card, { backgroundColor: surface }]}>
      <Text accessibilityRole="header" style={styles.title}>{t('now_lyrics')} · {t('setting_live_preview')}</Text>
      <View style={styles.sample}>
        <Text size={size} style={line}>{t('setting_lyric_preview_line1')}</Text>
        <Text size={size} style={line} color={theme['c-650']}>{t('setting_lyric_preview_line2')}</Text>
      </View>
      <View style={styles.row}>
        <Text size={13}>{t('play_detail_setting_lrc_font_size')}</Text>
        <Text size={13} color={accent}>{size}</Text>
      </View>
      <Slider accessibilityLabel={t('play_detail_setting_lrc_font_size')} minimumValue={100} maximumValue={300}
        step={2} value={fontSize} minimumTrackTintColor={accent} maximumTrackTintColor={theme['c-300']} thumbTintColor={accent}
        onValueChange={setDraft} onSlidingComplete={value => {
          setDraft(null)
          if (value != fontSize) updateSetting({ 'playDetail.vertical.style.lrcFontSize': value })
        }} />
      <FilterTabs compact value={textAlign} items={alignments.map(action => ({ action, label: t(`play_detail_setting_lrc_align_${action}`) }))}
        onChange={value => { updateSetting({ 'playDetail.style.align': value }) }} />
    </View>
  )
})

export default memo(() => {
  const t = useI18n()

  return (
    <Section title={sectionTitle(t, 'player')}>
      <PlayHighQuality />
      <IsAutoplay />
      <IsEnableAudioFade />
      <LoudnessNorm />
      <DeviceProfiles />
      <DrivingModeSetting />
      <IsSavePlayTime />
      {Platform.OS == 'android' && (
        <>
          <IsHandleAudioFocus />
          <IsShowBluetoothLyric />
          <IsShowBluetoothFullLyric />
          <IsShowNotificationImage />
        </>
      )}
      <LyricPreview />
      <IsShowLyricTranslation />
      <IsShowLyricRoma />
      <IsS2T />
    </Section>
  )
})

const styles = StyleSheet.create({
  card: { marginLeft: 15, marginVertical: 12, paddingTop: 14, paddingBottom: 4, borderRadius: 16 },
  title: { fontWeight: '600', paddingHorizontal: 14 },
  sample: { gap: 8, padding: 14 },
  line: { fontFamily: 'sans-serif-medium', letterSpacing: 0.45 },
  row: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
})
