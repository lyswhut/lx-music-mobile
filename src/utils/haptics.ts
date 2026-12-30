import { performHaptic } from './nativeModules/utils'

export const haptic = {
  tick: () => { performHaptic('tick') },
  impact: () => { performHaptic('impact') },
  confirm: () => { performHaptic('confirm') },
  longPress: () => { performHaptic('longPress') },
}
