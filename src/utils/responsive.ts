import { useMemo } from 'react'
import { useWindowDimensions } from 'react-native'

export type ScreenTier = 'phone' | 'medium' | 'tablet'

export interface ResponsiveLayout {
  width: number
  height: number
  tier: ScreenTier
  isTablet: boolean
  isWide: boolean
  isLandscape: boolean
  contentMaxWidth: number
  gutter: number
  gridColumns: (minCardWidth?: number, maxCols?: number, availableWidth?: number) => number
}

export const TABLET_BREAKPOINT = 840
export const WIDE_BREAKPOINT = 600

export const useResponsive = (): ResponsiveLayout => {
  const { width, height } = useWindowDimensions()

  return useMemo(() => {
    const isTablet = width >= TABLET_BREAKPOINT
    const isWide = width >= WIDE_BREAKPOINT
    const tier: ScreenTier = isTablet ? 'tablet' : isWide ? 'medium' : 'phone'
    const isLandscape = width > height
    const contentMaxWidth = isTablet ? 1180 : isWide ? 820 : width
    const gutter = isTablet ? 28 : isWide ? 24 : 20

    const gridColumns = (minCardWidth = 170, maxCols = 5, availableWidth?: number) => {
      const span = availableWidth ?? Math.min(width, contentMaxWidth) - gutter * 2
      if (!isWide) return 2
      return Math.max(2, Math.min(maxCols, Math.floor((span + 16) / (minCardWidth + 16))))
    }

    return {
      width,
      height,
      tier,
      isTablet,
      isWide,
      isLandscape,
      contentMaxWidth,
      gutter,
      gridColumns,
    }
  }, [width, height])
}
