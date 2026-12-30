import { SectionList, StyleSheet, TouchableOpacity, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import GlassSheet from '@/components/common/GlassSheet'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { toast } from '@/utils/tools'
import { handleCollect, handlePlay } from '../listAction'

const groups = ['charts_cat_hot', 'charts_cat_rising', 'charts_cat_global', 'charts_cat_style'] as const

export interface Chart {
  id: string
  name: string
  source: LX.OnlineSource
  category: typeof groups[number]
}

export const getCategory = (name: string): Chart['category'] => {
  if (/新歌|飙升|潜力|风向|趋势|先锋/.test(name)) return 'charts_cat_rising'
  if (/语|欧美|全球|内地|港台|香港|台湾|日本|韩国|美国|英国|法国|俄罗斯|Billboard|Oricon|UK|iTunes|KKBOX/i.test(name)) return 'charts_cat_global'
  if (/^(?:热歌|流行|网络|抖音|抖快|快手|TOP|听歌识曲|热评|分享|雷达|蜂鸟流行|黑胶VIP)/i.test(name)) return 'charts_cat_hot'
  return 'charts_cat_style'
}

interface Props {
  boards: Chart[]
  active: string
  onSelect: (board: Chart) => void
  onClose: () => void
}

export default ({ boards, active, onSelect, onClose }: Props) => {
  const theme = useTheme()
  const t = useI18n()
  const sections = groups.map(key => ({ key, data: boards.filter(board => board.category == key) }))
    .filter(section => section.data.length)
  const perform = (action: 'play' | 'collect', item: Chart) => {
    onClose()
    const task = action == 'play' ? handlePlay(item.id) : handleCollect(item.id, item.name, item.source)
    void task.catch(() => { toast(t('load_failed')) })
  }

  return (
    <GlassSheet title={t('charts_all')} onClose={onClose}>
      <SectionList sections={sections} keyExtractor={board => board.id} showsVerticalScrollIndicator={false}
        stickySectionHeadersEnabled={false}
        renderSectionHeader={({ section }) => (
          <Text accessibilityRole="header" style={styles.heading} color={theme['c-650']} size={14}>{t(section.key)}</Text>
        )}
        contentContainerStyle={styles.list} renderItem={({ item }) => {
          const selected = item.id == active
          const color = selected ? theme['c-primary'] : theme['c-750']
          return (
            <View style={[styles.item, selected && { backgroundColor: theme['c-primary-alpha-900'] }]}>
              <TouchableOpacity accessibilityRole="button" accessibilityState={{ selected }} onPress={() => { onSelect(item) }}
                style={styles.name}>
                {selected && <AppIcon name="check" color={color} size={20} />}
                <Text size={16} color={selected ? color : theme['c-font']} numberOfLines={1} style={[styles.title, selected && styles.bold]}>{item.name}</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.button} onPress={() => { perform('collect', item) }}
                accessibilityRole="button" accessibilityLabel={t('collect') + ' ' + item.name}>
                <AppIcon name="heart" size={20} color={color} />
              </TouchableOpacity>
              <TouchableOpacity style={styles.button} onPress={() => { perform('play', item) }}
                accessibilityRole="button" accessibilityLabel={t('play_all') + ' ' + item.name}>
                <AppIcon name="play" filled size={23} color={color} />
              </TouchableOpacity>
            </View>
          )
        }} />
    </GlassSheet>
  )
}

const styles = StyleSheet.create({
  heading: { fontWeight: '700', marginHorizontal: 14, marginTop: 16, marginBottom: 6 },
  title: { flexShrink: 1 },
  bold: { fontWeight: 'bold' },
  list: { paddingHorizontal: 10, paddingBottom: 16 },
  item: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, borderRadius: 16 },
  name: { flex: 1, minHeight: 53, paddingLeft: 8, flexDirection: 'row', gap: 8, alignItems: 'center' },
  button: { width: 44, height: 48, alignItems: 'center', justifyContent: 'center' },
})
