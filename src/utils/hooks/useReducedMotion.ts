import { useSyncExternalStore } from 'react'
import { AccessibilityInfo, type EmitterSubscription } from 'react-native'

let reduced = true
let subscription: EmitterSubscription | undefined
const listeners = new Set<() => void>()
const update = (value: boolean) => {
  reduced = value
  listeners.forEach(notify => { notify() })
}

const subscribe = (notify: () => void) => {
  listeners.add(notify)
  if (!subscription) {
    subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', update)
    void AccessibilityInfo.isReduceMotionEnabled().then(update)
  }
  return () => {
    listeners.delete(notify)
    if (!listeners.size) {
      subscription?.remove()
      subscription = undefined
    }
  }
}

export const useReducedMotion = () => useSyncExternalStore(subscribe, () => reduced)
