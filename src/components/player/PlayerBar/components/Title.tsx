import { StyleSheet, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'

export default ({ name, singer }: Pick<LX.Player.MusicInfo, 'name' | 'singer'>) => {
  const theme = useTheme()
  return (
    <View style={styles.text}>
      <Text numberOfLines={1} size={15} style={styles.title}>{name}</Text>
      <Text numberOfLines={1} size={13} style={styles.artist} color={theme['c-700']}>{singer}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  text: { flex: 1, gap: 1 },
  title: { fontWeight: '700', includeFontPadding: false },
  artist: { fontWeight: '500', includeFontPadding: false },
})
