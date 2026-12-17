import AsyncStorage from '@react-native-async-storage/async-storage'
import { NativeModules } from 'react-native'
import settingState from '@/store/setting/state'

interface LoudnessModule {
  applyLoudnessNormalization: (enabled: boolean, gainMb: number) => Promise<boolean>
  measureAudioLoudness: (filePath: string) => Promise<{ rmsDb: number, recommendedGainMb: number } | null>
}

const audioFx = NativeModules.AudioFxModule as Partial<LoudnessModule> | undefined
const key = 'yuyin.loudness.map'
const limit = 2000
const sourceGain: Record<LX.Source, number> = { tx: 0, wy: -120, kg: -80, kw: 100, mg: -50, local: 0 }
const gains = new Map<string, number>()
let loaded: Promise<void> | undefined
let write = Promise.resolve()
let mostRecent: string | undefined
let request = 0

const validGain = (gain: unknown): gain is number => typeof gain == 'number' && Number.isInteger(gain) && Math.abs(gain) <= 900

const restore = async() => {
  const raw = await AsyncStorage.getItem(key)
  if (raw == null) return
  // Ordered entries preserve LRU order even for numeric song IDs.
  let entries: unknown
  try {
    entries = JSON.parse(raw)
  } catch (error) {
    console.warn('Discarding invalid loudness cache', error)
    return
  }
  if (!Array.isArray(entries)) return
  for (const entry of entries.slice(-limit)) {
    if (!Array.isArray(entry) || typeof entry[0] != 'string' || !validGain(entry[1])) continue
    gains.set(entry[0], entry[1])
    mostRecent = entry[0]
  }
}

const load = async() => {
  loaded ??= restore().catch(error => {
    loaded = undefined
    throw error
  })
  return loaded
}

const remember = async(id: string, gain: number) => {
  gains.delete(id)
  gains.set(id, gain)
  mostRecent = id
  if (gains.size > limit) gains.delete(gains.keys().next().value!)
  const save = async() => AsyncStorage.setItem(key, JSON.stringify([...gains]))
  write = write.then(save, save)
  return write
}

export const getTrackGainMb = async(song: LX.Music.MusicInfo): Promise<number> => {
  await load()
  const gain = gains.get(song.id)
  if (gain == null) return sourceGain[song.source]
  if (mostRecent != song.id) {
    void remember(song.id, gain).catch(error => { console.warn('Failed to save loudness history', error) })
  }
  return gain
}

export const measureAndStoreOfflineLoudness = async(songId: string, filePath: string): Promise<number | null> => {
  const result = await audioFx?.measureAudioLoudness?.(filePath)
  if (!result || !validGain(result.recommendedGainMb)) return null
  await load()
  await remember(songId, result.recommendedGainMb)
  return result.recommendedGainMb
}

export const applyTrackLoudness = async(song: LX.Music.MusicInfo | null, enabled = settingState.setting['player.loudnessNorm']): Promise<void> => {
  const current = ++request
  let gain = 0
  if (enabled && song) {
    gain = await getTrackGainMb(song).catch(error => {
      console.warn('Using source gain because loudness cache is unavailable', error)
      return sourceGain[song.source]
    })
  }
  if (current == request) await audioFx?.applyLoudnessNormalization?.(enabled && song != null, gain)
}
