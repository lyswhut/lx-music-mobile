import AsyncStorage from '@react-native-async-storage/async-storage'
import { useSyncExternalStore } from 'react'
import { State } from 'react-native-track-player'
import { updateSetting } from '@/core/common'
import { isInitialized, setVolume } from '@/plugins/player'
import { getPlaybackState, isTempId } from '@/plugins/player/utils'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { qualitys } from '@/utils/data'
import { getCurrentOutputDevice, onAudioDeviceChanged, speaker, type OutputDeviceInfo } from '@/utils/nativeModules/audioDevice'
import { play } from './player'

export type { OutputDeviceInfo }

export interface DeviceAudioProfile {
  id: string
  name: string
  type: OutputDeviceInfo['type']
  volume: number
  eqPreset: LX.AppSetting['player.eqPreset']
  quality: LX.Quality
  updatedAt: number
}

type Profiles = Record<string, DeviceAudioProfile>
type ProfilePatch = Partial<Pick<DeviceAudioProfile, 'volume' | 'eqPreset' | 'quality'>>
const key = 'yuyin.device.profiles'
const qualities = new Set<LX.Quality>([...qualitys, '192k', 'ape', 'wav'])
const listeners = new Set<() => void>()
let snapshot: { device: OutputDeviceInfo, profiles: Profiles } = { device: speaker, profiles: {} }
let pending = Promise.resolve()
let dispose: (() => void) | undefined

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

const publish = (changes: Partial<typeof snapshot>) => {
  snapshot = { ...snapshot, ...changes }
  listeners.forEach(listener => { listener() })
}

// Serialize whole-map writes and volume changes. A late native write must not win
// over the next device, even if the previous device has already disconnected.
const enqueue = async(action: () => Promise<void>) => {
  pending = pending.then(action, action)
  return pending
}

const restore = async() => {
  const raw = await AsyncStorage.getItem(key)
  if (raw == null) return
  const saved = JSON.parse(raw) as Profiles
  const profiles: Profiles = {}
  for (const [id, profile] of Object.entries(saved)) {
    if (profile?.id != id || typeof profile.name != 'string' || !Number.isFinite(profile.updatedAt)) continue
    if (!['bluetooth', 'wired', 'speaker', 'usb', 'car'].includes(profile.type)) continue
    if (!Number.isFinite(profile.volume) || profile.volume < 0 || profile.volume > 1) continue
    if (!['off', 'pop', 'bass', 'vocal', 'night', 'custom'].includes(profile.eqPreset) || !qualities.has(profile.quality)) continue
    profiles[id] = profile
  }
  publish({ profiles })
}

const persist = async(profiles: Profiles) => {
  await AsyncStorage.setItem(key, JSON.stringify(profiles))
  publish({ profiles })
}

const saveCurrentProfile = async(patch: ProfilePatch) => {
  const { device } = snapshot
  const { setting } = settingState
  return enqueue(async() => {
    const { profiles } = snapshot
    const previous = profiles[device.id]
    const profile: DeviceAudioProfile = {
      id: device.id,
      name: device.name,
      type: device.type,
      volume: patch.volume ?? previous?.volume ?? setting['player.volume'],
      eqPreset: patch.eqPreset ?? previous?.eqPreset ?? setting['player.eqPreset'],
      quality: patch.quality ?? previous?.quality ?? setting['player.playQuality'],
      updatedAt: Date.now(),
    }
    await persist({ ...profiles, [device.id]: profile })
  })
}

const removeProfile = async(id: string) => enqueue(async() => {
  const profiles = { ...snapshot.profiles }
  delete profiles[id]
  await persist(profiles)
})

export const useCurrentDeviceProfile = () => {
  const { device, profiles } = useSyncExternalStore(subscribe, () => snapshot)
  return {
    device,
    profile: device.id in profiles ? profiles[device.id] : null,
    allProfiles: Object.values(profiles).sort((a, b) => b.updatedAt - a.updatedAt),
    saveCurrentProfile,
    removeProfile,
  }
}

export const initDeviceProfiles = (): () => void => {
  if (dispose) return dispose
  let revision = 0
  void enqueue(restore).catch(error => { console.warn('Failed to restore device profiles', error) })

  const switchTo = (device: OutputDeviceInfo, headsetConnected = false) => {
    const current = ++revision
    const song = playerState.playMusicInfo.musicInfo
    const resume = headsetConnected && song && !playerState.isPlay && settingState.setting['player.autoResumeHeadset']
    publish({ device })
    void enqueue(async() => {
      if (current != revision) return
      const profile = snapshot.profiles[device.id]
      if (profile && settingState.setting['player.deviceProfiles']) {
        // configUpdated runs applyAudioFxFromSetting and keeps the EQ controls in sync.
        updateSetting({
          'player.volume': profile.volume,
          'player.eqPreset': profile.eqPreset,
          'player.playQuality': profile.quality,
        })
        if (isInitialized()) await setVolume(profile.volume)
        if (current != revision) return
        const preset = global.i18n.t(`play_detail_setting_eq_${profile.eqPreset}`)
        global.app_event.sourceNotice({ label: device.name, detail: `${Math.round(profile.volume * 100)}% · ${preset} · ${profile.quality}` })
      }
      if (device.isCarBluetooth && settingState.setting['player.autoDrivingMode']) global.app_event.openDrivingMode()
      if (!resume || !isInitialized()) return
      const paused = await getPlaybackState() == State.Paused
      if (current != revision || !paused || song !== playerState.playMusicInfo.musicInfo || playerState.isPlay) return
      if (isTempId() || global.lx.gettingUrlId || global.lx.isPlayedStop) return
      if (settingState.setting['player.autoResumeHeadset']) play()
    }).catch(error => { console.warn('Failed to apply output device settings', error) })
  }

  const unsubscribe = onAudioDeviceChanged(({ device, previousType, connected }) => {
    switchTo(device, connected && previousType == 'speaker' && device.type != 'speaker')
  })
  void getCurrentOutputDevice().then(device => {
    // A hotplug event can arrive before the initial query resolves.
    if (revision == 0) switchTo(device)
  }).catch(error => { console.warn('Failed to read audio output', error) })

  dispose = () => {
    revision++
    unsubscribe()
    dispose = undefined
  }
  return dispose
}
