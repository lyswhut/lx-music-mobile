import { NativeModules } from 'react-native'

interface AudioFxModule {
  applyAudioFx: (enabled: boolean, bands: number[], bassStrength: number) => Promise<boolean>
  releaseAudioFx: () => void
}

const audioFx = NativeModules.AudioFxModule as AudioFxModule | undefined

export const applyAudioFx = async(enabled: boolean, bands: number[], bassStrength: number) => {
  if (!audioFx) return false
  return audioFx.applyAudioFx(enabled, bands, bassStrength)
}

export const releaseAudioFx = () => { audioFx?.releaseAudioFx() }
