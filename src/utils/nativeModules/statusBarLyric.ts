import { NativeModules } from 'react-native'

interface StatusBarLyricModule {
  setEnabled: (enabled: boolean) => void
  sendLyric: (line: string, title: string, artist: string, durationMs: number, positionMs: number) => void
  clearLyric: () => void
  isSupported: () => Promise<boolean>
}

const lyric = NativeModules?.StatusBarLyricModule as StatusBarLyricModule | undefined

export const setEnabled = (enabled: boolean): void => { lyric?.setEnabled(enabled) }
export const sendLyric = (line: string, title: string, artist: string, durationMs: number, positionMs: number): void => {
  lyric?.sendLyric(line, title, artist, durationMs, positionMs)
}
export const clearLyric = (): void => { lyric?.clearLyric() }
export const isSupported = async(): Promise<boolean> => lyric ? lyric.isSupported() : false
