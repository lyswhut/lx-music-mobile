import { NativeModules } from 'react-native'
import { updateSetting } from '@/core/common'
import { getData, saveData } from '@/plugins/storage'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { debounce } from '@/utils/common'
import { applyAudioFx } from '@/utils/nativeModules/audioFx'
import { initDeviceProfiles } from './deviceProfile'
import { applyTrackLoudness } from './loudness'

export const EQ_PRESETS = {
  off: [0, 0, 0, 0, 0],
  pop: [2, 1, 0, 2, 3],
  bass: [6, 4, 0, 0, 1],
  vocal: [-2, 1, 4, 3, 0],
  night: [-3, 0, 2, 0, -4],
}
export const EQ_BAND_LABELS = ['60Hz', '230Hz', '910Hz', '3.6kHz', '14kHz']

const audioFx = NativeModules.AudioFxModule as { setAudioSessionId?: (sessionId: number) => void } | undefined
export const setAudioSessionId = (sessionId: number) => { audioFx?.setAudioSessionId?.(sessionId) }

const syncLoudness = () => {
  const { musicInfo, quality } = playerState.playMusicInfo
  const song = musicInfo && ('progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo)
  void applyTrackLoudness(quality?.track ?? song).catch(error => { console.warn('Failed to apply track loudness', error) })
}

export const applyAudioFxFromSetting = async(setting = settingState.setting) => {
  const preset = setting['player.eqPreset']
  const bands = preset == 'custom' ? setting['player.eqBands'] : EQ_PRESETS[preset]
  const bass = setting['player.bassBoost']
  return applyAudioFx(preset != 'off' || bass > 0, bands, bass)
}

// The shared settings merger only accepts primitives. Keep the custom curve
// separately on disk and publish it through the usual configUpdated event.
const bandsKey = 'player.eqBands'
const publishBands = (bands: number[]) => {
  settingState.setting = { ...settingState.setting, [bandsKey]: bands }
  global.state_event.configUpdated([bandsKey], { [bandsKey]: bands })
}
const saveBands = debounce(async(bands: number[]) => saveData(bandsKey, bands))

export const setCustomEqBands = (bands: number[]) => {
  publishBands(bands)
  if (settingState.setting['player.eqPreset'] != 'custom') updateSetting({ 'player.eqPreset': 'custom' })
  saveBands(bands)
}

export const initAudioFx = (setting: LX.AppSetting) => {
  void applyAudioFxFromSetting(setting)
  initDeviceProfiles()
  syncLoudness()
  global.state_event.on('playMusicInfoChanged', syncLoudness)
  global.state_event.on('configUpdated', keys => {
    if (keys.includes('player.loudnessNorm')) syncLoudness()
    if (keys.includes('player.eqPreset') || keys.includes(bandsKey) || keys.includes('player.bassBoost')) {
      void applyAudioFxFromSetting()
    }
  })

  const initialBands = setting[bandsKey]
  void getData<number[]>(bandsKey).then(bands => {
    if (settingState.setting[bandsKey] !== initialBands || !Array.isArray(bands)) return
    if (bands.length == EQ_BAND_LABELS.length && bands.every(db => Number.isFinite(db) && Math.abs(db) <= 12)) publishBands(bands)
  }).catch(err => { console.warn('Failed to restore equalizer bands', err) })
}
