import { useSyncExternalStore } from 'react'
import { Dimensions, Platform, StatusBar } from 'react-native'
import { getSafeAreaInsetsSync, getWindowSize as getWindowSizeRaw, type SafeAreaInsets } from './nativeModules/utils'

export type SizeHandler = (size: { width: number, height: number }) => void
export const getWindowSize = async(initial = false) => {
  let size
  try {
    size = await getWindowSizeRaw()
  } catch {
    return Dimensions.get('window')
  }
  const window = Dimensions.get('window')
  if (size?.width && size.height) return { width: size.width / window.scale, height: size.height / window.scale }
  // Android can report zero pixels before the activity attaches.
  if (initial && Platform.OS == 'android') {
    return { width: Math.round(window.width), height: Math.round(window.height) + (StatusBar.currentHeight ?? 0) }
  }
  return window
}

let insets = Platform.OS == 'ios' ? getSafeAreaInsetsSync() : { top: 0, bottom: 0, left: 0, right: 0 }
const insetListeners = new Set<() => void>()
const subscribeInsets = (listener: () => void) => {
  insetListeners.add(listener)
  return () => { insetListeners.delete(listener) }
}
export const useSafeAreaInsets = () => useSyncExternalStore(subscribeInsets, () => insets)
export const setSafeAreaInsets = (next: SafeAreaInsets) => {
  if (insets.top == next.top && insets.bottom == next.bottom && insets.left == next.left && insets.right == next.right) return
  insets = next
  for (const listener of insetListeners) listener()
}

export const windowSizeTools = {
  size: {
    width: 0,
    height: 0,
  },
  listeners: [] as SizeHandler[],
  getSize() {
    return this.size
  },
  onSizeChanged(handler: SizeHandler) {
    this.listeners.push(handler)

    return () => {
      this.listeners.splice(this.listeners.indexOf(handler), 1)
    }
  },
  async init() {
    this.size = await getWindowSize(true)
    return this.size
  },
  setWindowSize(width: number, height: number) {
    this.size = {
      width: Math.round(width),
      height: Math.round(height),
    }
    for (const handler of this.listeners) handler(this.size)
  },
}
