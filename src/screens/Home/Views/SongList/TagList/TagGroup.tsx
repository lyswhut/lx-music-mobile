import { StyleSheet, View } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { TYPOGRAPHY } from '@/theme/typography'
import { type Tag } from './List'

export interface TagGroupProps {
  name: string
  tags: Tag[]
  activeTag?: string
  onTagChange: (tag: string) => void
}

export const tagLabel = (tag: Tag) => tag[{ zh_cn: 0, zh_tw: 1, en_us: 2 }[global.i18n.locale]]

export default ({ name, tags, activeTag, onTagChange }: TagGroupProps) => {
  const { theme, surface } = useGlassColors()
  return (
    <View>
      <Text accessibilityRole="header" style={styles.title}>{name}</Text>
      <View style={styles.tags}>
        {tags.map(tag => {
          const selected = activeTag == tag[0]
          return (
            <SpringPressable key={tag[0]} accessibilityRole="button" accessibilityState={{ selected }}
              hitSlop={3} onPress={() => { onTagChange(tag[0]) }}
              contentStyle={[styles.tag, { backgroundColor: selected ? theme['c-primary-alpha-800'] : surface }]}>
              <Text size={14} color={selected ? theme['c-primary-dark-400'] : theme['c-850']}
                style={{ fontWeight: selected ? '700' : '500' }}>{tagLabel(tag)}</Text>
            </SpringPressable>
          )
        })}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  title: { ...TYPOGRAPHY.headline, marginBottom: 10 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  tag: { paddingHorizontal: 15, minHeight: 38, borderRadius: 19, justifyContent: 'center' },
})
