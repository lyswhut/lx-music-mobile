import { NativeEventEmitter, NativeModules } from 'react-native'

export type SystemAction =
  | 'resume' | 'daily' | 'shuffle_love' | 'search' | 'sleep_timer'
  | 'toggle_favorite' | 'cycle_mode' | 'close_player' | 'tile_play_pause'
  | 'play' | 'pause' | 'next' | 'previous' | `auto_play:${string}`

interface SystemEntryModule {
  getPendingShortcut: () => Promise<SystemAction | null>
  updateTileState: (playing: boolean, title: string, artist: string) => void
  updateNotificationActions: (isFavorite: boolean, playMode: LX.AppSetting['player.togglePlayMethod']) => void
  syncAutoCatalog: (json: string) => void
  addListener: (event: string) => void
  removeListeners: (count: number) => void
}

const entry = NativeModules?.SystemEntryModule as SystemEntryModule | undefined
export const isSystemEntryAvailable = entry != null

export const getPendingShortcut = async(): Promise<SystemAction | null> => entry ? entry.getPendingShortcut() : null
export const updateTileState = (playing: boolean, title: string, artist: string): void => {
  entry?.updateTileState(playing, title, artist)
}
export const updateNotificationActions = (isFavorite: boolean, playMode: LX.AppSetting['player.togglePlayMethod']): void => {
  entry?.updateNotificationActions(isFavorite, playMode)
}
export const syncAutoCatalog = (json: string): void => { entry?.syncAutoCatalog(json) }

export const onSystemAction = (handler: (action: SystemAction) => void): () => void => {
  if (!entry) return () => undefined
  const subscription = new NativeEventEmitter(entry).addListener('yuyin-system-action', handler)
  return () => { subscription.remove() }
}
