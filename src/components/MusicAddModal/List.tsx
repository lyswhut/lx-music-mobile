import { FlatList, StyleSheet } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useMyList } from '@/store/list/hook'
import { useGlassColors } from '@/components/common/Glass'
import ListItem from './ListItem'

interface Props {
  song?: LX.Music.MusicInfo
  excludeId: string
  saving: boolean
  onSelect: (id: string) => void
  onCreate: () => void
}

export default ({ song, excludeId, saving, onSelect, onCreate }: Props) => {
  const [love, ...playlists] = useMyList()
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  const row = (item: LX.List.MyListInfo) => (
    <ListItem key={item.id} list={item} song={song} disabled={saving} onSelect={onSelect} />
  )
  return (
    <FlatList
      style={styles.list}
      contentContainerStyle={styles.content}
      data={playlists.filter(item => item.id != excludeId)}
      keyExtractor={item => item.id}
      renderItem={({ item }) => row(item)}
      ListHeaderComponent={<>
        {love.id != excludeId && row(love)}
        <Text accessibilityRole="header" size={13} color={theme['c-650']} style={styles.heading}>{t('nav_love')}</Text>
        <SpringPressable accessibilityRole="button" scaleTo={0.98} disabled={saving}
          contentStyle={styles.create} onPress={onCreate}>
          <MaterialIcons name="add" color={accent} size={24} />
          <Text size={16} color={accent} style={styles.label}>{t('list_create')}</Text>
        </SpringPressable>
      </>}
    />
  )
}

const styles = StyleSheet.create({
  list: { flexGrow: 0, flexShrink: 1 },
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 12 },
  heading: { marginTop: 16, marginBottom: 2, fontWeight: '600' },
  create: { flexDirection: 'row', alignItems: 'center', minHeight: 50, paddingLeft: 5, gap: 17 },
  label: { fontWeight: '600', flexShrink: 1 },
})
