import { buildActiveThemeColors } from '@/theme/themes'
import state from './state'

export default {
  setTheme(theme: LX.Theme) {
    state.theme = buildActiveThemeColors(theme)
    global.state_event.themeUpdated(state.theme)
  },
  setShouldUseDarkColors(shouldUseDarkColors: boolean) {
    state.shouldUseDarkColors = shouldUseDarkColors
  },
  setCoverAccentColor(hex: string | null) {
    state.coverAccentColor = hex
  },
}
