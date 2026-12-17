import { NativeEventEmitter, NativeModules } from 'react-native'

export interface MusicWidgetState {
  title: string
  singer: string
  lyric: string
  picUrl: string
  isPlay: boolean
  isFavorite: boolean
}

export type WidgetAction = 'prev' | 'playPause' | 'next' | 'favorite'

interface NativeWidget {
  updateMusicWidget: (payload: MusicWidgetState) => void
  consumePendingAction: () => Promise<WidgetAction | null>
  addListener: (event: string) => void
  removeListeners: (count: number) => void
}

const widget = NativeModules.WidgetModule as NativeWidget | undefined
export const isWidgetAvailable = widget != null

export const updateMusicWidget = (payload: MusicWidgetState) => {
  widget?.updateMusicWidget(payload)
}

export const consumePendingAction = async(): Promise<WidgetAction | null> => widget ? widget.consumePendingAction() : null

export const onWidgetAction = (handler: (action: WidgetAction) => void) => {
  if (!widget) return
  const subscription = new NativeEventEmitter(widget).addListener('widget-action', handler)
  return () => { subscription.remove() }
}
