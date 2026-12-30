import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { getNetworkState } from '@/utils/nativeModules/utils'

export const checkWifiConnected = async() => {
  const { connected, isWifi } = await getNetworkState()
  return connected && isWifi
}

const listeners = new Set<() => void>()
let request = 0
const refresh = () => {
  const id = ++request
  void getNetworkState().then(({ connected, isWifi }) => {
    if (id != request || (state.connected == connected && state.isWifi == isWifi)) return
    state = { connected, isWifi, refresh }
    listeners.forEach(listener => { listener() })
  }, error => {
    // Keep the last known state until the next poll.
    console.warn('Network state unavailable', error)
  })
}

let state = { connected: true, isWifi: false, refresh }
let stopWatching: () => void
const subscribe = (listener: () => void) => {
  listeners.add(listener)
  refresh()
  if (listeners.size == 1) {
    const subscription = AppState.addEventListener('change', status => {
      if (status == 'active') refresh()
    })
    const timer = setInterval(() => {
      if (AppState.currentState == 'active') refresh()
    }, 12000)
    stopWatching = () => {
      request++
      subscription.remove()
      clearInterval(timer)
    }
  }
  return () => {
    listeners.delete(listener)
    if (!listeners.size) stopWatching()
  }
}

export const useNetworkState = () => useSyncExternalStore(subscribe, () => state)
