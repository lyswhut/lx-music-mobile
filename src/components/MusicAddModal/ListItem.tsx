import { StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Image from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { useI18n } from '@/lang'
import { useMusicList } from '@/store/list/hook'
import { usePlaylistCover } from '@/core/playlistCover'
import { useGlassColors } from '@/components/common/Glass'

interface Props {
  list: LX.List.MyListInfo
  song?: LX.Music.MusicInfo
  disabled: boolean
  onSelect: (id: string) => void
}

export default ({ list, song, disabled, onSelect }: Props) => {
  const t = useI18n()
  const { theme, accent, divider } = useGlassColors()
  const songs = useMusicList(list.id)
  const exists = song && songs.some(item => item.id == song.id)
  const icon = list.id == LIST_IDS.LOVE ? 'favorite' : 'queue-music'
  const { art } = usePlaylistCover(list.id, songs[0])
  const detail = exists ? t('list_sheet_exists') : t('library_count', { n: songs.length })
  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={`${list.name} · ${detail}`}
      disabled={disabled} onPress={() => { onSelect(list.id) }} contentStyle={styles.row} scaleTo={0.98}>
      {art && list.id != LIST_IDS.LOVE
        ? <Image style={styles.icon} url={art} />
        : <View style={[styles.icon, { backgroundColor: theme['c-primary-alpha-900'] }]}>
            <MaterialIcons name={icon} size={21} color={accent} />
          </View>}
      <View style={[styles.body, { borderBottomColor: divider }]}>
        <Text size={16} style={styles.label} numberOfLines={1}>{list.name}</Text>
        <Text size={13} color={theme['c-650']} numberOfLines={1}>{detail}</Text>
      </View>
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { width: 34, height: 34, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  body: {
    flex: 1,
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  label: { flex: 1, fontWeight: '500' },
})
