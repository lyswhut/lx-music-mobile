/**
 * 听书功能文案常量（Tab 页 + 专辑详情层共用）。
 * 站点接口口径（section 五档 / status 两态）在这里翻译成中文文案，屏内不再散落字面量。
 */
import type { TyAlbumListItem, TySection } from '@/core/audiobook'

/** 分区 chip 选项：key 即 rank 接口 section 参数，顺序即展示顺序 */
export interface AudiobookSectionItem {
  key: TySection
  label: string
}

export const NEW_UI_AUDIOBOOK_SECTIONS: readonly AudiobookSectionItem[] = [
  { key: 'latest', label: '最新' },
  { key: 'hot', label: '热门' },
  { key: 'new', label: '新书' },
  { key: 'ranking', label: '榜单' },
  { key: 'playlist', label: '推荐' },
]

/** 专辑连载状态文案：站点 status 0=已完结 1=连载中 */
export const audiobookStatusLabel = (status: number): string => (status === 0 ? '已完结' : '连载中')

/** 卡片 meta 行：题材 · N 集 · 状态（书架条目没有 cat，字段取子集即可） */
export const audiobookCardMeta = (
  album: Pick<TyAlbumListItem, 'count' | 'status'> & Partial<Pick<TyAlbumListItem, 'type' | 'cat'>>,
): string =>
  [album.type || album.cat, album.count ? `${album.count} 集` : null, audiobookStatusLabel(album.status)]
    .filter(Boolean)
    .join(' · ')

/** 空态 / 加载态 / 错误态文案 */
export const NEW_UI_AUDIOBOOK_EMPTY = {
  loading: '正在把听书目录取回来 · 稍等',
  failed: '听书列表没取到 · 网络不稳，稍后再试',
  empty: '这个分区暂时没有专辑 · 换一个分区看看',
  detailError: '这份专辑暂时取不到内容 · 网络不稳，稍后再试',
  chaptersEmpty: '这份专辑还没有可听的章节',
} as const

/** 分页状态行文案（与排行榜 / 歌单池同语义） */
export const NEW_UI_AUDIOBOOK_STATUS = {
  loading: '正在载入下一批…',
  retry: '这一批没有载入 · 点击重试',
  /** 详情层首载：章节一次性全量返回，没有「下一批」，措辞分开 */
  chaptersLoading: '正在取回章节列表 · 长书稍等',
} as const

/** 详情层固定文案 */
export const NEW_UI_ABK_LABELS = {
  crumb: '听书 · 专辑',
  back: '返回',
  playFailed: '章节起播失败',
  playbackError: '听书播放出错 · 请重试',
  playAll: '播放全部',
  shuffle: '随机听一章',
  intro: '简介',
  introExpand: '展开全部',
  introCollapse: '收起',
  /** 顶栏心形钮：无障碍文案与切换反馈 */
  favorite: '收藏本专辑',
  unfavorite: '取消收藏',
  favorited: '已加入「我的听书」',
  unfavorited: '已移出「我的听书」',
  /** 「继续收听」主钮：报章号，秒位在点按后由续播定位机制消化 */
  resume: (chapterIdx: number): string => `继续收听 · 第${chapterIdx}章`,
} as const

/** 详情层章节取数超时护栏（与歌单详情同档） */
export const NEW_UI_ABK_LOAD_TIMEOUT_MS = 30_000
