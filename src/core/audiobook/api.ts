/**
 * 听书（tingyoufm）数据层。
 *
 * 设计取舍：
 * - 听书章节不另起播放栈，而是映射成既有音乐体系的「伪音源」在线曲目（source='tingyou'），
 *   播放页 / Minibar / 通知栏 / 上下曲 / 进度 / 播放模式全部白嫖主播放器；
 *   因此本模块只负责「站点接口 → 曲目对象」的翻译，不碰 core/player。
 * - 不改 LX.OnlineSource 类型联合（src/types/common.d.ts 保持不动），source 在构造边界处断言，
 *   读取处一律 `(musicInfo.source as string) === 'tingyou'` 比较。
 * - 播放地址（play_url）带签名时效，绝不落 store 缓存：fetchPlayUrl 每次现取，
 *   core/music/online.ts 的 getMusicUrl 对 'tingyou' 走早退分支绕开缓存与切源。
 * - id / listId 约定：曲目 id = `tingyou__${albumId}__${chapter.index}`，
 *   临时队列 listId = `tingyou__${albumId}`，从 id split('__') 即可反解回章节坐标。
 */
import { httpFetch } from '@/utils/request'
import { AUDIOBOOK_API_BASE } from '@/config/remoteUrls'

/** 专辑列表分区（站点 rank 接口的 section 参数） */
export type TySection = 'latest' | 'hot' | 'new' | 'ranking' | 'playlist'

/** 专辑列表项（rank 接口 items 元素） */
export interface TyAlbumListItem {
  id: number
  title: string
  author: string
  /** 播音者 */
  teller: string
  cover_url: string
  /** 大类，如 '有声小说' */
  cat: string
  /** 细分题材，如 '古代言情' */
  type: string
  /** 总集数 */
  count: number
  /** 0=已完结 1=连载中 */
  status: number
  play_count: number
  intro: string
  /** 更新时间戳（秒） */
  updated_at: number
}

/** 专辑详情（album 接口 data；比列表项多 synopsis，其余同构） */
export interface TyAlbum extends TyAlbumListItem {
  synopsis?: string
}

/** 章节（chapters 接口 chapters 元素；index 为 1-based，play 接口按它寻址） */
export interface TyChapter {
  id: number
  index: number
  title: string
  /** 时长（秒） */
  duration: number
}

/** 列表页取数结果 */
export interface TyAlbumPage {
  items: TyAlbumListItem[]
  hasMore: boolean
  page: number
}

/** 搜索结果项（search 接口比 rank 少 play_count / intro，多 description） */
export type TySearchAlbum = Omit<TyAlbumListItem, 'play_count' | 'intro'> & {
  description?: string
}

/** 搜索结果页（每页 10 条，has_more 判尾，total 报总数） */
export interface TySearchPage {
  items: TySearchAlbum[]
  hasMore: boolean
  total: number
  page: number
}

/** 曲目 id / 临时队列 listId 前缀 */
export const AUDIOBOOK_SOURCE = 'tingyou'
export const AUDIOBOOK_ID_PREFIX = 'tingyou__'

/** 专辑 → 临时队列 listId（与歌单详情 setTempList 的 listId 约定同构） */
export const audiobookListId = (albumId: number | string): string => `${AUDIOBOOK_ID_PREFIX}${albumId}`

/** 章节 → 伪音源曲目 id */
const chapterSongId = (albumId: number | string, chapterIndex: number): string =>
  `${AUDIOBOOK_ID_PREFIX}${albumId}__${chapterIndex}`

/** 秒 → mm:ss（超 1 小时进位为 h:mm:ss；听书长章不出现「61:05」这类怪串） */
const formatInterval = (seconds: number): string => {
  const total = Math.max(0, Math.round(seconds || 0))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const s = total % 60
  const mm = String(m).padStart(2, '0')
  const ss = String(s).padStart(2, '0')
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`
}

/**
 * 取 JSON。rank / album / chapters 以 data 字段包体（unwrap=true，缺 data 视为失败）；
 * play / search 直接返回顶层字段（unwrap=false，只校验 200 与非空体，并兼容偶发的 data 包裹形态）。
 * 非 200 / 缺预期包体一律按失败抛出，错误带上响应原文片段便于真机定位。
 */
const bodyPreview = (body: unknown): string => {
  const text = typeof body === 'string' ? body : JSON.stringify(body ?? null)
  return text.length > 120 ? `${text.slice(0, 120)}…` : text
}
const fetchJson = async(path: string, options?: Record<string, unknown>, unwrap = true): Promise<any> => {
  // 基址外化到 config/remoteUrls（构建脚本注入，仓库版恒空）：空即未配置，直接抛给上层错误态
  if (!AUDIOBOOK_API_BASE) throw new Error('听书服务地址未配置')
  const { statusCode, body } = await httpFetch(`${AUDIOBOOK_API_BASE}${path}`, options).promise
  // httpFetch 的 body 联合类型是 string | Blob（JSON 已尽力 parse），SDK 侧同款按 any 用
  const data = body as any
  if (statusCode !== 200 || data == null) {
    throw new Error(`听书接口异常（${statusCode}）· ${bodyPreview(body)}`)
  }
  if (!unwrap) return data?.data ?? data
  if (data.data == null) {
    throw new Error(`听书接口异常（${statusCode}）· ${bodyPreview(body)}`)
  }
  return data.data
}

/** 专辑列表（分页，page_size=30，page 从 1 起） */
export const fetchAlbumList = async(section: TySection, page: number): Promise<TyAlbumPage> => {
  const data = await fetchJson(`/rank?section=${section}&page=${page}&cache_meta=1`)
  const items: TyAlbumListItem[] = Array.isArray(data?.items) ? data.items : []
  return { items, hasMore: !!data?.has_more, page: data?.page ?? page }
}

/**
 * 搜索专辑（POST /search，body { keyword, page }，每页 10 条，page 从 1 起）。
 * 响应是顶层 { detail, has_more, results, total }，无 data 包裹，故 unwrap=false。
 */
export const fetchSearchAlbums = async(keyword: string, page: number): Promise<TySearchPage> => {
  const data = await fetchJson('/search', {
    method: 'post',
    body: { keyword, page },
  }, false)
  const items: TySearchAlbum[] = Array.isArray(data?.results) ? data.results : []
  return { items, hasMore: !!data?.has_more, total: Number(data?.total) || 0, page }
}

/** 专辑详情 */
export const fetchAlbum = async(albumId: number | string): Promise<TyAlbum> =>
  fetchJson(`/album/${albumId}?cache_meta=1`)

/** 章节列表：一次性全量返回（长书可达数千章），available=false 视为取不到 */
export const fetchChapters = async(albumId: number | string): Promise<TyChapter[]> => {
  const data = await fetchJson(`/chapters/${albumId}?cache_meta=1`)
  if (data?.available === false) throw new Error('该专辑暂无可听章节')
  return Array.isArray(data?.chapters) ? data.chapters : []
}

/** 章节播放地址：带签名时效，只现取现用，调用方不得缓存 */
export const fetchPlayUrl = async(albumId: number | string, chapterIdx: number): Promise<string> => {
  // 注意：play 响应是顶层 {"play_url":...}，必须 unwrap=false——曾因漏传该参数
  // 走了 data 包裹校验，真机表现为「听书接口异常（200）」且无法播放
  const data = await fetchJson('/play', {
    method: 'post',
    body: { album_id: String(albumId), chapter_idx: chapterIdx },
  }, false)
  const url = data?.play_url
  if (typeof url !== 'string' || !url) {
    throw new Error(`听书播放地址获取失败 · ${bodyPreview(data)}`)
  }
  return url
}

/**
 * 章节 → 伪音源在线曲目（字段口径与歌单详情入队的 MusicInfoOnline 对齐）：
 * singer 用播音者兜作者；meta 带 albumId / songId / 封面，播放链路从 meta 或 id 反解坐标。
 */
export const chaptersToSongs = (
  album: Pick<TyAlbum, 'id' | 'title' | 'author' | 'teller' | 'cover_url'>,
  chapters: TyChapter[],
): LX.Music.MusicInfoOnline[] =>
  chapters.map(chapter => ({
    id: chapterSongId(album.id, chapter.index),
    name: chapter.title,
    singer: album.teller || album.author,
    // 边界断言：不改 LX.OnlineSource 联合，运行时 source 即 'tingyou'
    source: AUDIOBOOK_SOURCE as unknown as LX.Music.MusicInfoOnline['source'],
    interval: formatInterval(chapter.duration),
    meta: {
      songId: chapter.id,
      albumName: album.title,
      picUrl: album.cover_url || null,
      albumId: album.id,
      qualitys: [{ type: '128k', size: null }],
      _qualitys: { '128k': { size: null } },
    },
    // 整体断言收口：source 不在联合里、音质档位是字面量，逐字段对齐反比整体转更啰嗦
  }) as unknown as LX.Music.MusicInfoOnline)

/** 曲目反解出的章节坐标 */
export interface TyChapterRef {
  albumId: string
  /** 1-based，与 play 接口 chapter_idx 同口径 */
  chapterIdx: number
}

/**
 * 从曲目 id 反解专辑与章节序号；不是听书曲目（前缀不符 / 序号非数字）返回 null。
 * core/music/online.ts 的 getMusicUrl 早退分支靠它拿 play 接口入参。
 */
export const songToChapterRef = (musicInfo: LX.Music.MusicInfo): TyChapterRef | null => {
  if (!musicInfo.id.startsWith(AUDIOBOOK_ID_PREFIX)) return null
  const parts = musicInfo.id.split('__')
  if (parts.length !== 3) return null
  const chapterIdx = Number(parts[2])
  if (!Number.isFinite(chapterIdx) || chapterIdx < 1) return null
  return { albumId: parts[1], chapterIdx }
}
