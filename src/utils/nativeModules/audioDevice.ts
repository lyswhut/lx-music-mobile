import { DeviceEventEmitter, NativeEventEmitter, NativeModules, Platform } from 'react-native'

export interface OutputDeviceInfo {
  id: string
  name: string
  type: 'bluetooth' | 'wired' | 'speaker' | 'usb' | 'car'
  isCarBluetooth: boolean
}

export interface AudioDeviceChange {
  device: OutputDeviceInfo
  previousType: OutputDeviceInfo['type']
  connected: boolean
}

interface AudioDeviceModule {
  isAudioActive: () => Promise<boolean>
  getCurrentOutputDevice: () => Promise<OutputDeviceInfo>
  addListener: (event: string) => void
  removeListeners: (count: number) => void
}

const audioDevice = NativeModules.AudioDeviceModule as AudioDeviceModule | undefined
export const speaker: OutputDeviceInfo = { id: 'speaker:default', name: 'Speaker', type: 'speaker', isCarBluetooth: false }

export const getCurrentOutputDevice = async(): Promise<OutputDeviceInfo> => audioDevice ? audioDevice.getCurrentOutputDevice() : speaker

export const isAndroidAudioActive = async(): Promise<boolean> => {
  if (!audioDevice || Platform.OS != 'android') return false
  return audioDevice.isAudioActive()
}

export const onAudioDeviceChanged = (handler: (change: AudioDeviceChange) => void) => {
  if (!audioDevice) return () => undefined
  const emitter = Platform.OS == 'ios' ? new NativeEventEmitter(audioDevice) : DeviceEventEmitter
  const subscription = emitter.addListener('audio-device-changed', handler)
  return () => { subscription.remove() }
}
