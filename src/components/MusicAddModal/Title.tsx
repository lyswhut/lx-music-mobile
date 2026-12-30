import { StyleSheet, View } from 'react-native'
import Image from '@/components/common/Image'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { coverUrl } from '@/utils/cover'
import { useGlassColors } from '@/components/common/Glass'

export default ({ song, count }: { song?: LX.Music.MusicInfo, count: number }) => {
  const t = useI18n()
  const { theme, divider } = useGlassColors()
  return (
    <View style={[styles.summary, { borderBottomColor: divider }]}>
      {song
        ? <>
            <Image style={styles.cover} url={coverUrl(song.meta.picUrl, 220)} />
            <View style={styles.details}>
              <Text size={16} style={styles.name} numberOfLines={1}>{song.name}</Text>
              {!!song.singer && <Text size={14} color={theme['c-650']} numberOfLines={1}>{song.singer}</Text>}
            </View>
          </>
        : <Text size={15} color={theme['c-650']}>{t('list_selection_count', { num: count })}</Text>}
    </View>
  )
}

const styles = StyleSheet.create({
  summary: {
    marginHorizontal: 20,
    paddingBottom: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  cover: { width: 44, height: 44, borderRadius: 10 },
  details: { flex: 1, gap: 2 },
  name: { fontWeight: '600' },
})
