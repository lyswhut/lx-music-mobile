import HorizontalRail from '@/components/common/HorizontalRail'
import { type ReactNode } from 'react'
import { type DimensionValue, StyleSheet, View } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { playRecent, useRecentTracks } from '@/core/player/recent'
import { coverUrl } from '@/utils/cover'
import { haptic } from '@/utils/haptics'
import { useLayout } from '@/utils/hooks'
import { useResponsive } from '@/utils/responsive'

const gap = 14

export const AlbumRail = ({ children }: { children: (size: number) => ReactNode }) => {
  const { isWide, isTablet, gutter } = useResponsive()
  const { width, onLayout } = useLayout()
  const span = width - gutter * 2
  const columns = isTablet ? (span >= 6 * 144 + 5 * gap ? 6 : 5) : Math.max(3, Math.floor((span + gap) / (144 + gap)))
  // On phones the last card is cut off on purpose, which tells the user the rail scrolls.
  const peek = width ? Math.max(124, Math.min(160, Math.floor((width - gutter - gap * 2) / 2.4))) : 134
  const size = isWide && width ? Math.min(156, Math.floor((span + gap) / columns) - gap) : peek
  return (
    <View style={{ marginHorizontal: -gutter }}>
      <HorizontalRail onLayout={onLayout} contentContainerStyle={{ paddingHorizontal: gutter, gap }}>
        {children(size)}
      </HorizontalRail>
    </View>
  )
}

export default ({ grid = false, limit }: { grid?: boolean, limit?: number }) => {
  const { theme, hairline } = useGlassColors()
  const { isWide, gridColumns } = useResponsive()
  const tracks = useRecentTracks()
  const items = (width: DimensionValue) => tracks.slice(0, limit).map((track, index) => (
    <SpringPressable
      accessibilityRole="button"
      key={track.id}
      style={{ width }}
      scaleTo={grid ? 0.96 : 0.95}
      onPress={() => {
        haptic.tick()
        void playRecent(tracks, index)
      }}
    >
      <Image url={coverUrl(track.meta.picUrl, isWide ? 480 : 220)}
        style={[styles.art, grid ? styles.gridArt : { borderColor: hairline, borderWidth: StyleSheet.hairlineWidth }]} />
      <Text numberOfLines={1} size={14.5} style={styles.title}>{track.name}</Text>
      <Text numberOfLines={1} size={12.5} color={theme['c-650']}>{track.singer}</Text>
    </SpringPressable>
  ))
  return grid
    ? <View style={styles.grid}>{items(`${96 / gridColumns(144, 6)}%`)}</View>
    : <AlbumRail>{items}</AlbumRail>
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 20 },
  art: { width: '100%', aspectRatio: 1, borderRadius: 14 },
  gridArt: {
    borderRadius: 14,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#1b1726',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  title: { marginTop: 9, marginBottom: 2, fontWeight: '600', letterSpacing: -0.15 },
})
