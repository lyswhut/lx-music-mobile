import { memo } from 'react'
import { Platform, StyleSheet, Switch, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { useCurrentDeviceProfile } from '@/core/player/deviceProfile'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { qualitys } from '@/utils/data'
import { toast } from '@/utils/tools'
import { deviceProfileHint } from '../../Vertical/sections'

const deviceIcons = { bluetooth: 'bluetooth', wired: 'headset', speaker: 'speaker', usb: 'link', car: 'car' } as const

export default memo(() => {
  const t = useI18n()
  const { theme, accent, surface } = useGlassColors()
  const enabled = useSettingValue('player.deviceProfiles')
  const resume = useSettingValue('player.autoResumeHeadset')
  const { device, profile, saveCurrentProfile, removeProfile } = useCurrentDeviceProfile()
  const quality = profile && qualitys.find(type => type == profile.quality)

  const save = async() => {
    const { setting } = settingState
    await saveCurrentProfile({
      volume: setting['player.volume'],
      eqPreset: setting['player.eqPreset'],
      quality: setting['player.playQuality'],
    })
    toast(t('setting_device_saved', { name: device.name }))
  }
  const saveFailed = (error: unknown) => {
    console.error(error)
    toast(t('metadata_edit_modal_failed'))
  }

  return (
    <>
      <View style={styles.row}>
        <View style={styles.copy}>
          <Text>{t('setting_device_profiles')}</Text>
          <Text size={13} color={theme['c-650']}>{deviceProfileHint(t)}</Text>
        </View>
        <Switch value={enabled} accessibilityLabel={t('setting_device_profiles')} trackColor={{ true: accent }}
          onValueChange={value => { updateSetting({ 'player.deviceProfiles': value }) }} />
      </View>
      {enabled && (
        <View style={[styles.card, { backgroundColor: surface }]}>
          <View style={styles.header}>
            <AppIcon name={device.isCarBluetooth ? 'car' : deviceIcons[device.type]} color={accent} size={21} />
            <Text style={styles.device}>{t('setting_device_current', { name: device.name })}</Text>
          </View>
          {profile && (
            <View style={styles.parameters}>
              <Text size={13} color={theme['c-650']}>{t('play_detail_setting_volume')} {Math.round(profile.volume * 100)}%</Text>
              {Platform.OS == 'android' && <Text size={13} color={theme['c-650']}>EQ {t(`play_detail_setting_eq_${profile.eqPreset}`)}</Text>}
              <Text size={13} color={theme['c-650']}>{t('play_quality_button')} {quality ? t(`play_quality_${quality}`) : profile.quality}</Text>
            </View>
          )}
          <View style={styles.actions}>
            <SpringPressable accessibilityRole="button" contentStyle={styles.button} onPress={() => { void save().catch(saveFailed) }}>
              <Text size={14} color={accent}>{t('setting_device_save')}</Text>
            </SpringPressable>
            {profile && (
              <SpringPressable accessibilityRole="button" contentStyle={styles.button} onPress={() => { void removeProfile(device.id).catch(saveFailed) }}>
                <Text size={14}>{t('play_detail_setting_playback_rate_reset')}</Text>
              </SpringPressable>
            )}
          </View>
        </View>
      )}
      <View style={styles.row}>
        <Text style={styles.copy}>{t('setting_auto_resume_headset')}</Text>
        <Switch value={resume} accessibilityLabel={t('setting_auto_resume_headset')} trackColor={{ true: accent }}
          onValueChange={value => { updateSetting({ 'player.autoResumeHeadset': value }) }} />
      </View>
    </>
  )
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', marginLeft: 15, minHeight: 48, paddingVertical: 6, gap: 10 },
  copy: { flex: 1, gap: 4 },
  card: { marginLeft: 15, marginVertical: 8, paddingTop: 12, paddingHorizontal: 14, borderRadius: 16 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6 },
  device: { flex: 1, fontWeight: '600' },
  parameters: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', columnGap: 16, justifyContent: 'space-between' },
  button: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
})
