import { createThemeColors } from './utils'

export type ThemeAccentId = LX.AppSetting['theme.accent']
type PresetId = Exclude<ThemeAccentId, 'cover'>
export interface ThemeAppearance {
  mode?: LX.AppSetting['theme.mode']
  accent?: ThemeAccentId
  oledBlack?: boolean
}

export const ACCENT_PRESETS = [
  { id: 'crimson', hex: '#FA2D48', darkHex: '#FF375F', labelKey: 'theme_accent_crimson' },
  { id: 'emerald', hex: '#149E66', darkHex: '#30D158', labelKey: 'theme_accent_emerald' },
  { id: 'azure', hex: '#0A84FF', darkHex: '#409CFF', labelKey: 'theme_accent_azure' },
  { id: 'amber', hex: '#D97706', darkHex: '#FF9F0A', labelKey: 'theme_accent_amber' },
  { id: 'violet', hex: '#7C4DFF', darkHex: '#BF5AF2', labelKey: 'theme_accent_violet' },
  { id: 'slate', hex: '#4B5563', darkHex: '#9CA3AF', labelKey: 'theme_accent_slate' },
] as const

const names = {
  crimson: '樱红流光',
  emerald: '松石翠绿',
  azure: '晴空蔚蓝',
  amber: '琥珀暖橙',
  violet: '暮光星紫',
  slate: '岩灰极简',
  cover: '跟随封面',
}

const legacyAccents: Record<string, PresetId> = {
  red: 'crimson',
  pink: 'crimson',
  happy_new_year: 'crimson',
  xnkl: 'crimson',
  green: 'emerald',
  ming: 'emerald',
  blue: 'azure',
  blue_plus: 'azure',
  blue2: 'azure',
  naruto: 'azure',
  myzcbg: 'azure',
  orange: 'amber',
  brown: 'amber',
  purple: 'violet',
  mid_autumn: 'violet',
  jqbg: 'violet',
  black: 'slate',
  grey: 'slate',
  china_ink: 'slate',
  landingMoon: 'slate',
}

export const migrateLegacyThemeId = (id: string): Pick<ThemeAppearance, 'mode' | 'accent'> => {
  if (id == 'auto' || id == 'liquid') return { mode: 'system', accent: 'crimson' }
  if (Object.prototype.hasOwnProperty.call(legacyAccents, id)) {
    return { mode: ['black', 'grey', 'ming', 'landingMoon'].includes(id) ? 'dark' : 'light', accent: legacyAccents[id] }
  }
  const accent = id.replace(/^accent_/, '')
  if (accent == 'cover') return { accent }
  const preset = ACCENT_PRESETS.find(p => p.id == accent)
  return preset ? { accent: preset.id } : {}
}

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map(channel => {
    const v = channel / 255
    return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  })
  return r * 0.2126 + g * 0.7152 + b * 0.0722
}

// c-primary is also used for small text. Keep the original swatch in c-theme.
const readableAccent = (hex: string, dark: boolean) => {
  const rgb = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16))
  const surface = luminance(dark ? [40, 40, 46] : [241, 241, 246]) + 0.05
  const readable = (color: number[]) => {
    const value = luminance(color) + 0.05
    return (dark ? value / surface : surface / value) >= 4.5
  }
  let color = rgb
  for (let step = 1; step <= 100 && !readable(color); step++) {
    color = rgb.map(c => Math.round(c + ((dark ? 255 : 0) - c) * step / 100))
  }
  return `rgb(${color.join(', ')})`
}

export const createAccentTheme = (accent: ThemeAccentId, isDark: boolean, cover: string | null = null) => {
  const preset = ACCENT_PRESETS.find(p => p.id == accent) ?? ACCENT_PRESETS[0]
  const hex = accent == 'cover' && cover ? cover : isDark ? preset.darkHex : preset.hex
  const primary = readableAccent(hex, isDark)
  const colors = createThemeColors(primary, isDark ? 'rgb(249,249,252)' : 'rgb(26,26,29)', isDark) as LX.ThemeColors
  const background = isDark ? '#131316' : '#FFFFFF'
  colors['c-theme'] = hex
  colors['c-primary-light-1000'] = background
  const neutrals = isDark
    ? [background, '#1E1E23', '#28282E', '#333339', '#424249', '#505057', '#63636C', '#787881', '#93939D', '#ADADB6',
        '#B6B6C0', '#BEBEC8', '#C8C8D1', '#CECED7', '#D4D4DD', '#DCDCE3', '#E4E4EB', '#EAEAF0', '#F0F0F6', '#F5F5FA']
    : [background, '#F5F5F8', '#EEEEF2', '#E3E3EA', '#D2D2DA', '#BEBEC8', '#AAAAB5', '#93939E', '#7D7D87', '#6B6B74',
        '#63636C', '#595963', '#53535C', '#4B4B54', '#44444D', '#3D3D45', '#36363D', '#2F2F36', '#28282E', '#212126']
  neutrals.forEach((color, index) => {
    colors[`c-${String(index * 50).padStart(3, '0')}` as keyof LX.ThemeColors] = color
  })

  return {
    id: `accent_${accent}` as const,
    name: names[accent],
    isDark,
    isCustom: false,
    config: {
      themeColors: colors,
      extInfo: {
        'c-app-background': background,
        'c-main-background': background,
        'bg-image': '',
        'bg-image-position': 'center',
        'bg-image-size': 'cover',
        'c-badge-primary': primary,
        'c-badge-secondary': isDark ? '#30D158' : '#107A50',
        'c-badge-tertiary': isDark ? '#FF9F0A' : '#A55803',
      },
    },
  } satisfies LX.Theme
}

export const themes = [...ACCENT_PRESETS.map(({ id }) => createAccentTheme(id, false)), createAccentTheme('cover', false)]
export default themes

export const createActiveTheme = ({ id, name, isDark, config }: LX.Theme, oledBlack: boolean): LX.ActiveTheme => {
  const { themeColors: colors, extInfo } = config
  const resolve = (value: string) => value.startsWith('var(') ? colors[value.slice(4, -1) as keyof LX.ThemeColors] : value
  const oled = isDark && oledBlack
  const surface = oled ? '#0C0C0E' : colors['c-050']
  const accent = colors['c-primary']
  const border = oled ? 'rgba(255,255,255,0.34)' : isDark ? 'rgba(255,255,255,0.20)' : 'rgba(60,60,67,0.18)'

  return {
    id,
    name,
    isDark,
    ...colors,
    ...extInfo,
    'bg-image': undefined,
    'c-app-background': oled ? '#000000' : resolve(extInfo['c-app-background']),
    'c-main-background': oled ? '#000000' : resolve(extInfo['c-main-background']),
    'c-content-background': oled ? '#000000' : colors['c-primary-light-1000'],
    'c-primary-light-1000': oled ? '#000000' : colors['c-primary-light-1000'],
    'c-000': oled ? '#000000' : colors['c-000'],
    'c-050': surface,
    'c-100': oled ? surface : colors['c-100'],
    'c-badge-primary': resolve(extInfo['c-badge-primary']),
    'c-badge-secondary': resolve(extInfo['c-badge-secondary']),
    'c-badge-tertiary': resolve(extInfo['c-badge-tertiary']),
    'c-font': colors['c-1000'],
    'c-font-label': colors['c-500'],
    'c-primary-font': accent,
    'c-primary-font-hover': colors['c-primary-dark-100'],
    'c-primary-font-active': colors['c-primary-dark-200'],
    'c-primary-background': surface,
    'c-primary-background-hover': colors['c-primary-alpha-900'],
    'c-primary-background-active': colors['c-primary-alpha-800'],
    'c-primary-input-background': surface,
    'c-button-font': accent,
    'c-button-font-selected': colors['c-primary-dark-200'],
    'c-button-background': surface,
    'c-button-background-selected': colors['c-primary-alpha-900'],
    'c-button-background-hover': colors['c-primary-alpha-900'],
    'c-button-background-active': colors['c-primary-alpha-800'],
    'c-list-header-border-bottom': border,
    'c-border-background': border,
  }
}
