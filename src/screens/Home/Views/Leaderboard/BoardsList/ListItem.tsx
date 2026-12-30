import Text from '@/components/common/Text'
import { useTheme } from '@/store/theme/hook'
import Button from '@/components/common/Button'
import { createStyle } from '@/utils/tools'
import { type BoardItem } from '@/store/leaderboard/state'

export interface ListItemProps {
  item: BoardItem
  index: number
  longPressIndex: number
  activeId: string
  onShowMenu: (id: string, name: string, index: number) => void
  onBoundChange: (item: BoardItem) => void
}

export default ({ item, activeId, index, longPressIndex, onBoundChange, onShowMenu }: ListItemProps) => {
  const theme = useTheme()
  const active = activeId == item.id

  return (
    <Button
      style={[styles.button, active && { backgroundColor: theme['c-primary-alpha-900'] },
        index == longPressIndex && { backgroundColor: theme['c-button-background-active'] }]}
      accessibilityRole="button" accessibilityState={{ selected: active }}
      key={item.id} onLongPress={() => { onShowMenu(item.id, item.name, index) }}
      onPress={() => { onBoundChange(item) }}
    >
      <Text style={[styles.listName, active && styles.selected]} size={15} textBreakStrategy="simple" color={active ? theme['c-primary'] : theme['c-font']} numberOfLines={1}>{item.name}</Text>
    </Button>
  )
}

const styles = createStyle({
  button: { minHeight: 44, paddingHorizontal: 13, borderRadius: 16, justifyContent: 'center' },
  listName: { flexShrink: 1 },
  selected: { fontWeight: '700' },
})
