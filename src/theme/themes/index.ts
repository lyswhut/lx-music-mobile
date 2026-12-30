import type { ImageSourcePropType } from 'react-native'
import { getUserTheme, saveUserTheme } from '@/utils/data'
import { privateStorageDirectoryPath } from '@/utils/fs'
import settingState from '@/store/setting/state'
import themeState from '@/store/theme/state'
import themes, { ACCENT_PRESETS, createAccentTheme, createActiveTheme, migrateLegacyThemeId, type ThemeAppearance } from './themes'

export { default, themes, ACCENT_PRESETS, migrateLegacyThemeId, type ThemeAccentId, type ThemeAppearance } from './themes'
export type LocalTheme = typeof themes[number]

// Kept for the legacy theme picker. No artwork is bundled or loaded.
export const BG_IMAGES: Record<string, ImageSourcePropType | undefined> = {}

let userThemes: Promise<LX.Theme[]> | undefined
const loadUserThemes = async() => userThemes ??= getUserTheme()

export const getAllThemes = async() => ({
  themes,
  userThemes: await loadUserThemes(),
  dataPath: privateStorageDirectoryPath + '/theme_images',
})

export const saveTheme = async(theme: LX.Theme) => {
  const list = await loadUserThemes()
  const target = list.find(t => t.id == theme.id)
  if (target) Object.assign(target, theme)
  else list.push(theme)
  await saveUserTheme(list)
}

export const removeTheme = async(id: string) => {
  const list = await loadUserThemes()
  const index = list.findIndex(t => t.id == id)
  if (index < 0) return
  list.splice(index, 1)
  await saveUserTheme(list)
}

// Older backups are merged as primitive values, including null.
const storedId = () => {
  const id = settingState.setting['theme.id']
  return typeof id == 'string' ? id : 'liquid'
}

export const buildActiveThemeColors = (theme: LX.Theme): LX.ActiveTheme =>
  createActiveTheme(theme, settingState.setting['theme.oledBlack'])

export const getThemeAppearance = (): Required<ThemeAppearance> => {
  const setting = settingState.setting
  const id = storedId()
  const legacy = migrateLegacyThemeId(id)
  const savedMode = setting['theme.mode']
  const mode = savedMode == 'dark' || savedMode == 'light' ? savedMode : 'system'
  const savedAccent = setting['theme.accent']
  const accent = savedAccent == 'cover' || ACCENT_PRESETS.some(p => p.id == savedAccent) ? savedAccent : 'crimson'
  const useLegacy = !id.startsWith('accent_') && mode == 'system' && accent == 'crimson'
  return {
    mode: useLegacy && !setting['common.isAutoTheme'] ? legacy.mode ?? 'system' : mode,
    accent: useLegacy ? legacy.accent ?? 'crimson' : accent,
    oledBlack: setting['theme.oledBlack'],
  }
}

export const getAppearanceTheme = () => {
  const { mode, accent } = getThemeAppearance()
  const dark = mode == 'system' ? themeState.shouldUseDarkColors : mode == 'dark'
  return createAccentTheme(accent, dark, themeState.coverAccentColor)
}

export const getTheme = async(): Promise<LX.Theme> => {
  const id = storedId()
  if (!migrateLegacyThemeId(id).accent) {
    const custom = (await loadUserThemes()).find(theme => theme.id == id)
    if (custom) return custom
  }
  return getAppearanceTheme()
}
