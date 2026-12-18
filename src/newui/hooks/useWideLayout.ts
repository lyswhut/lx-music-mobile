import { createContext, useContext, useMemo } from 'react'
import { useWindowDimensions, type ViewStyle } from 'react-native'

import {
  WIDE,
  topbarHeight,
  wideColumnsOf,
  wideGridGapOf,
  wideLayerPaddingXOf,
  wideStructuralOf,
  wideTierOf,
  type WideStructural,
  type WideTier,
} from '@/newui/theme'

/** 双版 UI 形态：phone = 手机竖屏（现有底部 Tab 栏）；wide = 横屏 / 车机 / PAD（左导航 + 底部播放条） */
export type NewUiVariant = 'phone' | 'wide'

/**
 * 主屏宽屏版左侧导航占掉的宽度。
 * 主屏把页面子树包进 Provider 后，页面里的 useWideLayout / useGridItemWidth 自动按内容列宽算；
 * 推入式整屏页不在 Provider 内，仍按整个窗口算。
 */
export const WideContentInsetContext = createContext(0)

export interface WideLayout {
  /** 当前窗口宽（useWindowDimensions，横竖屏切换即时更新）；也是本档的唯一判据 */
  windowWidth: number
  /** 当前窗口高（仅用于双版判据） */
  windowHeight: number
  /** 双版形态：手机竖屏走现有 UI，其余（横屏 / 车机 / PAD）走左导航 + 底部播放条 */
  variant: NewUiVariant
  /** 实际内容列宽 = 窗口宽 − 左侧导航（主屏宽屏版）；推入式整屏页等于窗口宽 */
  contentWidth: number
  /** 档位名（compact = 手机竖屏档，全部字段回到竖屏基线） */
  tier: WideTier
  /** 栅格列数：宽屏版统一 4 列；手机竖屏维持基线（CARD_GRID.columns） */
  columns: number
  /** 该档栅格行间隙：medium / expanded = 16；compact 为 undefined，消费侧回退 CARD_GRID.rowGap */
  rowGap?: number
  /** 该档栅格列间隙：medium 14 / expanded 12；compact 为 undefined，消费侧回退 CARD_GRID.columnGap */
  columnGap?: number
  /** 该档内容盒限宽（dp）；竖屏档为 undefined = 不限宽 */
  contentMaxWidth?: number
  /** 铺进滚动容器 contentContainerStyle 的限宽 + 水平居中样式；竖屏档为 undefined */
  boxStyle?: ViewStyle
  /** 该档的结构度量覆盖；竖屏档为 undefined，消费侧一律 `wide?.xxx ?? 竖屏基线 token` */
  wide?: WideStructural
  /** 单列行屏居中轴的左右内衬；竖屏档 undefined = 各屏继续用自己的 16 基线 */
  layerPaddingX?: number
  /** 顶栏总高（含状态栏）；判档收在本 hook 里，消费点不自己拼阈值 */
  topBarHeight: (statusBarHeight: number) => number
}

/**
 * 双版形态与宽屏度量的唯一判据入口：手机竖屏 / 宽屏（横屏 / 车机 / PAD），内容盒限宽 620。
 * 消费侧只有三类动作：列数、栅格间隙与内容盒、结构度量（一律 `wide?.xxx ?? 竖屏基线`）。
 * 组件里不许再写 600 / 840 / 620 这类阈值；结构级形态由 `variant` 决定（宽屏左导航 + 底部播放条）。
 */
export const useWideLayout = (): WideLayout => {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions()
  const contentInsetLeft = useContext(WideContentInsetContext)
  // 窗口尺寸 / 左导航宽度不变时保持同一对象引用：容器是 memo 组件，样式对象每次新造会白重渲染
  return useMemo(() => {
    // 手机竖屏 = 窄且竖向；其余（横屏 / 车机 / PAD）一律走左导航 + 底部播放条
    const variant: NewUiVariant =
      windowWidth < WIDE.compactUpper && windowHeight >= windowWidth ? 'phone' : 'wide'
    const contentWidth = Math.max(0, windowWidth - contentInsetLeft)
    const contentMaxWidth = variant === 'wide' ? WIDE.contentMaxWidth : undefined
    const gap = wideGridGapOf(windowWidth)
    const wide = wideStructuralOf(windowWidth)
    return {
      windowWidth,
      windowHeight,
      variant,
      contentWidth,
      tier: wideTierOf(windowWidth),
      // 宽屏统一 4 列（含手机横屏 / 车机 / PAD）；手机竖屏维持基线
      columns: variant === 'wide' ? WIDE.expandedColumns : wideColumnsOf(windowWidth),
      rowGap: gap?.rowGap,
      columnGap: gap?.columnGap,
      contentMaxWidth,
      // 百分比宽 + maxWidth 取较小者，alignSelf 水平居中
      boxStyle: contentMaxWidth === undefined
        ? undefined
        : { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center' },
      wide,
      layerPaddingX: wideLayerPaddingXOf(windowWidth),
      topBarHeight: statusBarHeight => topbarHeight(statusBarHeight, wide),
    }
  }, [windowWidth, windowHeight, contentInsetLeft])
}
