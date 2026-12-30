import { Image, StyleSheet } from 'react-native'
import { genresImage } from '@/resources/images'

export const genres = ['mandopop', 'western', 'hiphop', 'rock', 'folk', 'instrumental'] as const

// The tiles share one decoded 2 × 3 atlas. Overscan the seams.
export default ({ index }: { index: number }) => (
  <Image source={genresImage} resizeMode="stretch" style={[styles.atlas, {
    left: index % 2 ? '-102%' : '-1%',
    top: `${-101 * Math.floor(index / 2) - 0.5}%`,
  }]} />
)

const styles = StyleSheet.create({
  atlas: { position: 'absolute', width: '202%', height: '303%' },
})
