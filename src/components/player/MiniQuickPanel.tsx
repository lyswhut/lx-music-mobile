import { useEffect, useState } from 'react'
import { ScrollView, StyleSheet, Switch, View } from 'react-native'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import Slider from '@/components/common/Slider'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import { setPlaybackRate as setLyricPlaybackRate } from '@/core/lyric'
import { getPlayQuality, getTrackQualities, TRY_QUALITYS_LIST } from '@/core/music/utils'
import { useCurrentDeviceProfile } from '@/core/player/deviceProfile'
import { switchTrackQuality } from '@/core/player/player'
import { cancelTimeoutExit, getTimeoutExitTime, startStopAfterCurrentTrack, startTimeoutExit, useTimeoutExitTimeInfo } from '@/core/player/timeoutExit'
import { useI18n } from '@/lang'
import { isInitialized, setPlaybackRate, setVolume, updateMetaData } from '@/plugins/player'
import { usePlayMusicInfo } from '@/store/player/hook'
import playerState from '@/store/player/state'
import { useSetting } from '@/store/setting/hook'
import { formatPlayTime2 } from '@/utils/common'
import { log } from '@/utils/log'
import { isNetworkConnected } from '@/utils/nativeModules/utils'
import { toast } from '@/utils/tools'

const rates = [0.75, 1, 1.25, 1.5, 2]
const preferences = [...TRY_QUALITYS_LIST, '128k' as const].reverse()

const Heading = ({ icon, label }: { icon: AppIconName, label: string }) => (
  <View style={styles.row}>
    <AppIcon name={icon} size={18} />
    <Text size={15} style={styles.heading}>{label}</Text>
  </View>
)

const Pill = ({ label, selected, disabled, onPress }: {
  label: string
  selected: boolean
  disabled?: boolean
  onPress: () => void
}) => {
  const { theme, accent, primaryText, surface } = useGlassColors()
  return (
    <SpringPressable accessibilityRole="radio" accessibilityState={{ checked: selected, disabled }}
      style={[styles.option, disabled && !selected && styles.disabled]} disabled={disabled} onPress={onPress}
      contentStyle={[styles.pill, { backgroundColor: selected ? accent : surface }]}>
      <Text size={13} style={styles.label} color={selected ? primaryText : theme['c-font']}>{label}</Text>
    </SpringPressable>
  )
}

const SleepTimer = ({ hasTrack }: { hasTrack: boolean }) => {
  const t = useI18n()
  const { time, isPlayedStop } = useTimeoutExitTimeInfo()
  const duration = getTimeoutExitTime()
  const label = isPlayedStop
    ? t('sleep_after_current_tip')
    : duration < 0 ? t('timeout_exit_tip_off') : t('timeout_exit_tip_on', { time: formatPlayTime2(time) })
  const start = (minutes: number) => {
    startTimeoutExit(minutes * 60)
    updateSetting({ 'player.timeoutExit': String(minutes) })
  }

  return (
    <View style={styles.section}>
      <Heading icon="moon" label={label} />
      <View style={styles.pills}>
        <Pill label={t('close')} selected={duration < 0 && !isPlayedStop} onPress={cancelTimeoutExit} />
        {[15, 30, 60].map(min => (
          <Pill key={min} label={t('sleep_preset_min', { min })} selected={duration == min * 60} onPress={() => { start(min) }} />
        ))}
        <Pill label={t('sleep_after_current')} disabled={!hasTrack} selected={isPlayedStop} onPress={startStopAfterCurrentTrack} />
      </View>
    </View>
  )
}

const changeRate = async(rate: number) => {
  const ready = isInitialized()
  if (ready) await setPlaybackRate(rate)
  updateSetting({ 'player.playbackRate': rate })
  void setLyricPlaybackRate(rate)
  if (ready) void updateMetaData(playerState.musicInfo, playerState.isPlay, true)
}

export default ({ onClose }: { onClose: () => void }) => {
  const t = useI18n()
  const { accent, theme, surface, divider } = useGlassColors()
  const { device, profile, saveCurrentProfile } = useCurrentDeviceProfile()
  const { musicInfo, quality } = usePlayMusicInfo()
  const setting = useSetting()
  const [previewVolume, setPreviewVolume] = useState<number>()
  const [switching, setSwitching] = useState(false)
  const [sources, setSources] = useState(global.lx.qualityList)
  useEffect(() => {
    const refresh = () => { setSources(global.lx.qualityList) }
    global.state_event.on('apiSourceUpdated', refresh)
    return () => { global.state_event.off('apiSourceUpdated', refresh) }
  }, [])

  const choice = quality?.apiId == setting['common.apiSource'] ? quality : undefined
  const track = musicInfo && !('progress' in musicInfo) && musicInfo.source != 'local' ? choice?.track ?? musicInfo : null
  const options = track ? getTrackQualities(track, sources, choice?.unavailable ?? []) : []
  const preference = setting['player.playQuality']
  const selected = track && options.length
    ? quality?.localFormat ? undefined : choice?.type ?? getPlayQuality(preference, track)
    : preference
  const chooseQuality = async(type: LX.Quality) => {
    if (!options.length) {
      updateSetting({ 'player.playQuality': type })
      return
    }
    setSwitching(true)
    try {
      if (!await isNetworkConnected()) {
        toast(t('play_quality_offline'))
        return
      }
      if (musicInfo === playerState.playMusicInfo.musicInfo) await switchTrackQuality(type)
    } catch (error) {
      log.error('Switch track quality', error)
      toast(t('play_quality_failed'), 'long')
    } finally {
      setSwitching(false)
    }
  }
  const save = () => {
    void saveCurrentProfile({ volume: setting['player.volume'], eqPreset: setting['player.eqPreset'], quality: selected ?? preference })
      .then(() => { toast(t('setting_device_saved', { name: device.name })) })
      .catch(error => {
        log.error('Save device profile', error)
        toast(t('metadata_edit_modal_failed'), 'long')
      })
  }
  const currentVolume = Math.round(setting['player.volume'] * 100)

  return (
    <GlassSheet title={t('mini_quick_panel_title')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        <SleepTimer hasTrack={!!musicInfo} />
        <View style={styles.section}>
          <View style={styles.row}>
            <Heading icon="wave" label={options.length ? t('play_quality_button') : t('setting_play_play_quality')} />
            {(switching || quality?.localFormat) && <Text color={accent} size={13}>{switching ? t('loading') : quality?.localFormat}</Text>}
          </View>
          <View style={styles.pills}>
            {(options.length ? options : preferences).map(type => (
              <Pill key={type} label={t(`play_quality_${type}`)} selected={selected == type}
                disabled={switching || selected == type} onPress={() => { void chooseQuality(type) }} />
            ))}
          </View>
        </View>
        <View style={styles.section}>
          <Heading icon="speed" label={t('play_detail_setting_playback_rate')} />
          <View style={styles.pills}>
            {rates.map(rate => (
              <Pill key={rate} label={`${Number.isInteger(rate) ? rate.toFixed(1) : rate}x`} selected={setting['player.playbackRate'] == rate}
                onPress={() => { void changeRate(rate) }} />
            ))}
          </View>
        </View>
        <View>
          <View style={styles.row}>
            <Heading icon="volume" label={t('play_detail_setting_volume')} />
            <Text color={accent} style={styles.label}>{previewVolume ?? currentVolume}%</Text>
          </View>
          <Slider minimumValue={0} maximumValue={100} step={1} value={currentVolume}
            onValueChange={value => {
              setPreviewVolume(value)
              if (isInitialized()) void setVolume(value / 100)
            }}
            onSlidingComplete={value => {
              setPreviewVolume(undefined)
              updateSetting({ 'player.volume': value / 100 })
            }} />
          <View style={styles.row}>
            <Heading icon="equalizer" label={t('setting_loudness_norm')} />
            <Switch accessibilityLabel={t('setting_loudness_norm')} value={setting['player.loudnessNorm']}
              trackColor={{ true: accent }} onValueChange={enabled => { updateSetting({ 'player.loudnessNorm': enabled }) }} />
          </View>
        </View>
        <View style={[styles.device, { backgroundColor: surface }]}>
          <Heading icon={device.type == 'wired' || device.type == 'usb' ? 'headset' : device.type} label={t('setting_device_current', { name: device.name })} />
          {profile && <Text size={13} color={theme['c-650']}>
            {`${Math.round(profile.volume * 100)}% · ${t(`play_detail_setting_eq_${profile.eqPreset}`)} · ${profile.quality}`}
          </Text>}
          <SpringPressable accessibilityRole="button" contentStyle={[styles.save, { borderTopColor: divider }]} onPress={save}>
            <Text color={accent} style={styles.label}>{t('setting_device_save')}</Text>
          </SpringPressable>
        </View>
        <SpringPressable accessibilityRole="button" contentStyle={[styles.row, styles.driving]} onPress={() => {
          onClose()
          global.app_event.openDrivingMode()
        }}>
          <Heading icon="car" label={t('driving_mode_enter')} />
          <AppIcon name="chevron-right" size={18} color={theme['c-650']} />
        </SpringPressable>
      </ScrollView>
    </GlassSheet>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 18, paddingTop: 4, paddingBottom: 20, gap: 16 },
  section: { gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexShrink: 1, minHeight: 24 },
  heading: { fontWeight: '600', flexGrow: 1, flexShrink: 1 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  option: { flexGrow: 1 },
  disabled: { opacity: 0.45 },
  pill: { paddingHorizontal: 9, paddingVertical: 8, minHeight: 40, borderRadius: 22, justifyContent: 'center' },
  label: { fontWeight: '600', textAlign: 'center', fontVariant: ['tabular-nums'] },
  device: { paddingHorizontal: 14, paddingTop: 12, gap: 8, borderRadius: 18 },
  save: { alignItems: 'center', justifyContent: 'center', minHeight: 44, borderTopWidth: StyleSheet.hairlineWidth },
  driving: { minHeight: 44 },
})
