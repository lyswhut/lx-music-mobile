import { createContext } from 'react'
import themes, { createActiveTheme } from '@/theme/themes/themes'

interface InitState {
  shouldUseDarkColors: boolean
  coverAccentColor: string | null
  theme: LX.ActiveTheme
}

const state: InitState = {
  shouldUseDarkColors: false,
  coverAccentColor: null,
  theme: createActiveTheme(themes[0], false),
}

export const ThemeContext = createContext(state.theme)
export default state
