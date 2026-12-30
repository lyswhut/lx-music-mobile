import { StyleSheet, View } from 'react-native'
import Slider from '@react-native-community/slider'
import FilterTabs from '@/components/common/FilterTabs'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { EQ_BAND_LABELS, EQ_PRESETS, setCustomEqBands } from '@/core/player/audioFx'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { haptic } from '@/utils/haptics'

const presets = ['off', 'pop', 'bass', 'vocal', 'night', 'custom'] as const

export default () => {
  const t = useI18n()
  const theme = useTheme()
  const preset = useSettingValue('player.eqPreset')
  const custom = useSettingValue('player.eqBands')
  const bass = useSettingValue('player.bassBoost')
  const bands = preset == 'custom' ? custom : EQ_PRESETS[preset]
  const sliderProps = {
    style: styles.slider,
    minimumTrackTintColor: theme['c-primary'],
    maximumTrackTintColor: theme['c-200'],
    thumbTintColor: theme['c-primary'],
  }

  return (
    <View style={styles.container}>
      <Text accessibilityRole="header" style={styles.heading}>{t('play_detail_setting_eq')}</Text>
      <FilterTabs
        compact
        items={presets.map(action => ({ action, label: t(`play_detail_setting_eq_${action}`) }))}
        value={preset}
        onChange={value => {
          haptic.tick()
          updateSetting({ 'player.eqPreset': value })
        }}
      />
      <View style={[styles.panel, { backgroundColor: theme.isDark ? '#ffffff0f' : '#7676800d' }]}>
        {EQ_BAND_LABELS.map((label, index) => (
          <View key={label} style={styles.row}>
            <Text size={13} style={styles.frequency}>{label}</Text>
            <Slider
              {...sliderProps}
              accessibilityLabel={label}
              minimumValue={-12}
              maximumValue={12}
              step={1}
              value={bands[index]}
              onValueChange={value => {
                const next = [...bands]
                next[index] = value
                setCustomEqBands(next)
              }}
            />
            <Text size={13} color={theme['c-font-label']} style={styles.value}>
              {bands[index] > 0 ? '+' : ''}{bands[index]} dB
            </Text>
          </View>
        ))}
        <View style={[styles.row, styles.bass, { borderTopColor: theme['c-150'] }]}>
          <Text size={13}>{t('play_detail_setting_bass_boost')}</Text>
          <Slider
            {...sliderProps}
            accessibilityLabel={t('play_detail_setting_bass_boost')}
            minimumValue={0}
            maximumValue={1000}
            step={10}
            value={bass}
            onValueChange={value => { updateSetting({ 'player.bassBoost': value }) }}
          />
          <Text size={13} color={theme['c-font-label']} style={styles.value}>{Math.round(bass / 10)}%</Text>
        </View>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { paddingTop: 5, paddingBottom: 15 },
  heading: { paddingHorizontal: 15 },
  panel: { marginHorizontal: 15, paddingHorizontal: 12, paddingVertical: 4, borderRadius: 18 },
  row: { flexDirection: 'row', alignItems: 'center' },
  slider: { flex: 1, height: 40 },
  frequency: { width: 58, fontWeight: '500' },
  value: { width: 54, textAlign: 'right', fontVariant: ['tabular-nums'] },
  bass: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: 3, paddingTop: 4 },
})
