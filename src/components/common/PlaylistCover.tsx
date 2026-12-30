import { memo, useMemo } from 'react'
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native'
import { usePlaylistCover } from '@/core/playlistCover'
import { useTheme } from '@/store/theme/hook'
import { coverUrl } from '@/utils/cover'
import BrandArtworkPlaceholder from './BrandArtworkPlaceholder'
import Image from './Image'

interface Props {
  listId: string
  tracks: LX.Music.MusicInfo[]
  size: number
  radius?: number
  style?: StyleProp<ViewStyle>
}

const getCovers = (tracks: LX.Music.MusicInfo[]) => {
  const urls = new Set<string>()
  let first: string | null | undefined
  for (const { meta } of tracks) {
    const url = coverUrl(meta.picUrl, 220)
    if (!url) continue
    first ??= coverUrl(meta.picUrl, 480)
    urls.add(url)
    if (urls.size == 4) return [...urls]
  }
  return first ? [first] : []
}

export default memo(({ listId, tracks, size, radius = 10, style }: Props) => {
  const theme = useTheme()
  const { custom } = usePlaylistCover(listId, tracks[0])
  const covers = useMemo(() => custom ? [custom] : getCovers(tracks), [custom, tracks])

  return (
    <View style={[styles.frame, {
      width: size, height: size, borderRadius: radius, backgroundColor: theme['c-content-background'],
    }, style]}>
      {covers.length == 4
        ? [0, 2].map(start => (
            <View key={start} style={styles.row}>
              <Image url={covers[start]} style={styles.tile} />
              <Image url={covers[start + 1]} style={styles.tile} />
            </View>
          ))
        : covers.length
          ? <Image url={covers[0]} style={styles.tile} />
          : <BrandArtworkPlaceholder variant="playlist" size={size} />}
    </View>
  )
})

const styles = StyleSheet.create({
  frame: { overflow: 'hidden', gap: StyleSheet.hairlineWidth },
  row: { flex: 1, flexDirection: 'row', gap: StyleSheet.hairlineWidth },
  tile: { flex: 1, borderRadius: 0 },
})
