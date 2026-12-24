import type { IconName } from '@/newui/components/Icon'

/** 五个页面 Tab 的 key：中央播放圆圈不占页 */
export const NEW_UI_TAB_KEYS = ['playlist', 'rank', 'book', 'mine', 'setting'] as const

export type NewUiTabKey = (typeof NEW_UI_TAB_KEYS)[number]

export interface TabDefinition {
  key: NewUiTabKey
  /** 底部文案 */
  label: string
  /** 图标 */
  icon: IconName
}

/**
 * 底部导航顺序与文案；TabBar 在第二项之后插入常驻播放圆圈（4 项即 playlist/rank | book/setting）。
 * `playlist` 内部 key 保留，文案为「首页」，返回落点也按它走。
 * 「我的」不再占底栏位（key 仍在 NEW_UI_TAB_KEYS 里），唯一入口是顶栏右上角头像。
 */
export const NEW_UI_TABS: readonly TabDefinition[] = [
  { key: 'playlist', label: '首页', icon: 'home' },
  { key: 'rank', label: '排行榜', icon: 'chart' },
  { key: 'book', label: '听书', icon: 'book' },
  { key: 'setting', label: '设定', icon: 'gear' },
]
