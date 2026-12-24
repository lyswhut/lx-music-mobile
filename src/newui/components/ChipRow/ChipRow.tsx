import { memo } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'

import { CHIP_ROW } from '@/newui/theme'

import { Chip } from '../Chip'

export interface ChipRowItem {
  key: string
  label: string
}

/** 行尾入口胶囊（如「全部分类」）：不属于选项集，点击走自己的 onPress（开浮层），不参与 activeKey 判定 */
export interface ChipRowTrailing {
  label: string
  onPress: () => void
}

export interface ChipRowProps {
  /** 选项 */
  items: ChipRowItem[]
  activeKey: string
  onSelect: (key: string) => void
  /**
   * 形态：`tabs` = 横向可滑胶囊条（缺省）；`cat` = 分类条（首页 / 听书页，整行铺满容器）。
   * 两者的间距节奏不同（cat 上下留白更大），颜色与 Chip 本身共用。
   */
  variant?: 'tabs' | 'cat'
  /** 行尾固定入口（可选）：渲染在全部选项之后，如歌单页「全部分类」 */
  trailing?: ChipRowTrailing
}

/**
 * 横向胶囊选择条，纯展示组件。
 * `tabs` 超出宽度可横滑；`cat` 分类条由页面放在列表外层作吸顶常驻，
 * 每个胶囊按文案自适应宽度，整行铺满容器 100%（不横滑）。
 */
export const ChipRow = memo(({ items, activeKey, onSelect, variant = 'tabs', trailing }: ChipRowProps) => {
  const isCat = variant === 'cat'
  const renderChips = () => (
    <>
      {items.map((item) => (
        <Chip
          key={item.key}
          label={item.label}
          active={item.key === activeKey}
          onPress={() => { onSelect(item.key) }}
          style={isCat ? styles.chipFill : undefined}
        />
      ))}
      {trailing && (
        <Chip label={trailing.label} onPress={trailing.onPress} style={isCat ? styles.chipFill : undefined} />
      )}
    </>
  )
  if (isCat) {
    return <View style={styles.rootCat}>{renderChips()}</View>
  }
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.root}
      contentContainerStyle={styles.content}
    >
      {renderChips()}
    </ScrollView>
  )
})

ChipRow.displayName = 'NewUIChipRow'

const styles = StyleSheet.create({
  /** 上边负值抵消标题区下边距，让胶囊贴近标题 */
  root: {
    marginTop: CHIP_ROW.marginTop,
    marginBottom: CHIP_ROW.marginBottom,
  },
  /**
   * 分类条：宽 100% 贴齐内容区（不做负 margin 贴屏边），上 2 / 下 4、交叉轴居中。
   */
  rootCat: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: CHIP_ROW.gap,
    marginTop: CHIP_ROW.catMarginTop,
    marginBottom: CHIP_ROW.catMarginBottom,
    paddingTop: CHIP_ROW.catPaddingTop,
    paddingBottom: CHIP_ROW.catPaddingBottom,
  },
  /** 胶囊宽度按文案自适应，再按比例吃满剩余宽度，整行加起来 = 容器 100% */
  chipFill: {
    flexGrow: 1,
    flexShrink: 1,
    flexBasis: 'auto',
    minWidth: 0,
  },
  /** 不写 alignItems：行内胶囊等高，拉伸与居中同解 */
  content: {
    gap: CHIP_ROW.gap,
  },
})
