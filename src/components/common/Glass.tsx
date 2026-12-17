import { memo } from 'react'
import { Platform, requireNativeComponent, StyleSheet, View, type ViewProps } from 'react-native'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'

export type GlassVariant = 'dock' | 'bar' | 'lens' | 'sheet' | 'artwork' | 'chip'
export type GlassQualityMode = LX.AppSetting['common.glassQuality']

export interface GlassProps {
  radius: number
  live?: boolean
  onArtwork?: boolean
  variant?: GlassVariant
  pressed?: boolean
}

const supportsBackdrop = Platform.OS == 'ios' || (Platform.OS == 'android' && Platform.Version >= 31)
export const Backdrop = supportsBackdrop ? requireNativeComponent<ViewProps>('LXBackdrop') : View
const GlassView = supportsBackdrop
  ? requireNativeComponent<ViewProps & GlassProps & { dark: boolean, quality: GlassQualityMode }>('LXGlassView')
  : null

const parseHexLuminance = (color: string) => {
  const hex = color.trim().replace(/^#/, '')
  const normalized = hex.length == 3
    ? hex.split('').map(ch => ch + ch).join('')
    : hex.length >= 6
      ? hex.slice(0, 6)
      : ''
  if (!/^[0-9a-fA-F]{6}$/.test(normalized)) return null
  const r = parseInt(normalized.slice(0, 2), 16) / 255
  const g = parseInt(normalized.slice(2, 4), 16) / 255
  const b = parseInt(normalized.slice(4, 6), 16) / 255
  const toLinear = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
  return 0.2126 * toLinear(r) + 0.7152 * toLinear(g) + 0.0722 * toLinear(b)
}

export const getContrastTextColor = (bgColor: string, fallbackDark = false) => {
  const lum = parseHexLuminance(bgColor)
  if (lum == null) return fallbackDark ? '#171719' : '#FFFFFF'
  return lum > 0.48 ? '#171719' : '#FFFFFF'
}

export const GLASS_RADII = {
  art: 10,
  card: 20,
  pill: 22,
  sheet: 28,
} as const

export const useGlassColors = () => {
  const theme = useTheme()
  const isDark = theme.isDark
  return {
    theme,
    accent: theme['c-primary'],
    primaryText: getContrastTextColor(theme['c-primary'], isDark),
    divider: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(60,60,67,0.12)',
    surface: isDark ? 'rgba(255,255,255,0.08)' : 'rgba(118,118,128,0.09)',
    chipBg: isDark ? 'rgba(255,255,255,0.11)' : 'rgba(255,255,255,0.68)',
    chipBorder: isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.88)',
    cardBg: isDark ? 'rgba(255,255,255,0.06)' : 'rgba(246,247,251,0.92)',
    cardBorder: isDark ? 'rgba(255,255,255,0.10)' : 'rgba(255,255,255,0.88)',
    elevatedBg: isDark ? 'rgba(38,39,46,0.96)' : 'rgba(255,255,255,0.96)',
    hairline: isDark ? 'rgba(255,255,255,0.12)' : 'rgba(60,60,67,0.14)',
    specularTop: isDark ? 'rgba(255,255,255,0.30)' : 'rgba(255,255,255,0.96)',
    innerRim: isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.72)',
    radii: GLASS_RADII,
  }
}

export default memo(({ radius, live = false, onArtwork = false, variant = 'dock', pressed = false }: GlassProps) => {
  const { theme: { isDark }, specularTop, innerRim } = useGlassColors()
  const quality = useSettingValue('common.glassQuality') ?? 'high'
  if (GlassView && live && quality != 'low') {
    return (
      <GlassView
        style={StyleSheet.absoluteFill}
        radius={radius}
        dark={isDark}
        onArtwork={onArtwork}
        variant={variant}
        pressed={pressed}
        quality={quality}
        live
      />
    )
  }

  const backgroundColor = onArtwork
    ? '#1a1b246e'
    : variant == 'sheet'
      ? (isDark ? '#1e1f26f2' : '#f8f9fcf2')
      : variant == 'chip'
        ? (isDark ? '#2a2b33d6' : '#ffffffd8')
        : (isDark ? '#22232ae6' : '#f7f8fcec')
  return (
    <View
      pointerEvents="none"
      style={[
        StyleSheet.absoluteFillObject,
        styles.fallback,
        {
          borderRadius: radius,
          backgroundColor,
          borderColor: onArtwork ? '#ffffff4d' : innerRim,
          borderTopColor: onArtwork ? 'rgba(255,255,255,0.46)' : specularTop,
        },
      ]}
    />
  )
})

const styles = StyleSheet.create({
  fallback: {
    borderWidth: StyleSheet.hairlineWidth,
    borderTopWidth: 1,
  },
})
