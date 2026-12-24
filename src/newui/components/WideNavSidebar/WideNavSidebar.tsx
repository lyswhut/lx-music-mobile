import { memo } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import type { TabDefinition } from '@/newui/const'
import { useWideLayout } from '@/newui/hooks/useWideLayout'
import { CAR_DRAWER, carDrawerWidthOf, FONT_WEIGHT, useTheme } from '@/newui/theme'

import { Icon } from '../Icon'

export interface WideNavSidebarProps {
  items: readonly TabDefinition[]
  activeKey: string
  onSelect: (key: string) => void
  /** 状态栏高度：导航栏自己避让，不和右侧顶栏叠层 */
  topInset: number
}

interface SidebarTabProps {
  item: TabDefinition
  active: boolean
  onSelect: (key: string) => void
}

/** 侧栏导航项：图标 + 文案横排，选中态主色洗底 */
const SidebarTab = memo(({ item, active, onSelect }: SidebarTabProps) => {
  const theme = useTheme()
  const color = active ? theme.colors.brand : theme.colors.text2
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={() => { onSelect(item.key) }}
      style={({ pressed }) => [
        styles.item,
        active && { backgroundColor: theme.colors.brandWash },
        pressed && styles.pressed,
      ]}
    >
      <Icon name={item.icon} size={CAR_DRAWER.navIcon} color={color} />
      <Text style={[styles.label, { color }]}>{item.label}</Text>
    </Pressable>
  )
})

SidebarTab.displayName = 'NewUiWideNavTab'

/**
 * 宽屏左侧导航栏（横屏 / 车机 / PAD）：只承载页面导航，播放条在底部通栏。
 * 手机竖屏不会挂载本组件。
 */
export const WideNavSidebar = memo(
  ({ items, activeKey, onSelect, topInset }: WideNavSidebarProps) => {
    const theme = useTheme()
    const { windowWidth } = useWideLayout()
    return (
      <View
        style={[
          styles.root,
          {
            width: carDrawerWidthOf(windowWidth),
            paddingTop: topInset + CAR_DRAWER.paddingTop,
            paddingBottom: CAR_DRAWER.paddingBottom,
            paddingHorizontal: CAR_DRAWER.paddingX,
            backgroundColor: theme.colors.bgSoft,
            borderRightColor: theme.colors.line,
          },
        ]}
      >
        {items.map(item => (
          <SidebarTab
            key={item.key}
            item={item}
            active={item.key === activeKey}
            onSelect={onSelect}
          />
        ))}
      </View>
    )
  },
)

WideNavSidebar.displayName = 'NewUiWideNavSidebar'

const styles = StyleSheet.create({
  root: {
    flexShrink: 0,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
  item: {
    height: CAR_DRAWER.navItemHeight,
    borderRadius: CAR_DRAWER.navRadius,
    paddingHorizontal: CAR_DRAWER.navItemPaddingX,
    flexDirection: 'row',
    alignItems: 'center',
    gap: CAR_DRAWER.navItemGap,
  },
  label: {
    fontSize: CAR_DRAWER.navLabelSize,
    fontWeight: FONT_WEIGHT.semibold,
  },
  pressed: {
    opacity: 0.72,
  },
})
