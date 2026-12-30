import settingState from '@/store/setting/state'
import themeActions from '@/store/theme/action'
import themeState from '@/store/theme/state'
import { getAppearanceTheme, getTheme, getThemeAppearance, migrateLegacyThemeId, type ThemeAppearance } from '@/theme/themes'
import { updateSetting } from './common'

export { ACCENT_PRESETS, migrateLegacyThemeId, type ThemeAccentId } from '@/theme/themes'

const saveAppearance = ({ mode, accent, oledBlack }: Required<ThemeAppearance>) => {
  updateSetting({
    'theme.id': `accent_${accent}`,
    'theme.mode': mode,
    'theme.accent': accent,
    'theme.oledBlack': oledBlack,
    'common.isAutoTheme': mode == 'system',
    'theme.dynamicBg': false,
  })
}

export const setThemeAppearance = (patch: ThemeAppearance) => {
  saveAppearance({ ...getThemeAppearance(), ...patch })
  themeActions.setTheme(getAppearanceTheme())
}

export const setCoverAccentColor = (hex: string | null) => {
  const value = hex?.trim().replace(/^#/, '')
  const color = value && /^[0-9a-f]{6}$/i.test(value) ? `#${value.toUpperCase()}` : null
  if (themeState.coverAccentColor == color) return
  themeActions.setCoverAccentColor(color)
  if (getThemeAppearance().accent == 'cover') themeActions.setTheme(getAppearanceTheme())
}

export const setShouldUseDarkColors = (shouldUseDarkColors: boolean) => {
  if (themeState.shouldUseDarkColors == shouldUseDarkColors) return
  themeActions.setShouldUseDarkColors(shouldUseDarkColors)
  // init/theme refreshes the appearance itself when the legacy switch is on.
  if (!settingState.setting['common.isAutoTheme'] && getThemeAppearance().mode == 'system') {
    themeActions.setTheme(getAppearanceTheme())
  }
}

let watchingLegacySwitch = false
export const applyTheme = (theme: LX.Theme) => {
  const setting = settingState.setting
  if (!watchingLegacySwitch) {
    watchingLegacySwitch = true
    global.state_event.on('configUpdated', keys => {
      if (!keys.includes('common.isAutoTheme') || keys.includes('theme.mode')) return
      const auto = settingState.setting['common.isAutoTheme']
      if (auto != (settingState.setting['theme.mode'] == 'system')) setThemeAppearance({ mode: auto ? 'system' : 'light' })
    })
  }
  if (!theme.isCustom && (theme.id != setting['theme.id'] || setting['theme.dynamicBg'])) saveAppearance(getThemeAppearance())
  themeActions.setTheme(theme)
}

export const setTheme = (id: string) => {
  const migration = migrateLegacyThemeId(id)
  if (migration.accent) {
    setThemeAppearance(migration)
    return
  }
  updateSetting({ 'theme.id': id })
  void getTheme().then(theme => {
    if (settingState.setting['theme.id'] == id) applyTheme(theme)
  })
}
