/**
 * 听书收藏（书架）模块级 store（新 UI 唯一读写入口）。
 * 模式照抄 newui/utils/contentPlatform：内存快照 + listeners + notify，惰性 load。
 * 持久化走 @/plugins/storage（key 见 config/constant storageDataPrefix.audiobookShelf），
 * 整份数组落盘；新收藏插头部，按专辑 id 去重。
 */
import { getData, saveData } from '@/plugins/storage'
import { storageDataPrefix } from '@/config/constant'

/** 书架条目：收藏时刻的专辑快照（站点后续改数据不回刷，够卡片与 hero 展示即可） */
export interface TyShelfAlbum {
  id: number | string
  title: string
  cover_url: string
  author: string
  teller: string
  type: string
  count: number
  /** 0=已完结 1=连载中 */
  status: number
  /** 收藏时刻（毫秒）；排序恒按插队顺序，此字段只留作展示/扩展 */
  addedAt: number
}

/** 收藏入参：除 id / title 外可缺，缺字段落空值 */
export type TyShelfAlbumInput = Omit<TyShelfAlbum, 'addedAt'>

type Listener = () => void
const listeners = new Set<Listener>()

let shelf: TyShelfAlbum[] = []
let loaded = false
let loading = false

const notify = () => {
  for (const listener of listeners) listener()
}

/** 专辑 id 站点侧是数字、passProps 可能是字符串，统一按字符串比对 */
const sameId = (a: number | string, b: number | string): boolean => String(a) === String(b)

/** 读回校验：只留形状完整的条目，缺字段补空值（旧存档/异常数据直接丢弃） */
const sanitizeStored = (raw: unknown): TyShelfAlbum[] => {
  if (!Array.isArray(raw)) return []
  const out: TyShelfAlbum[] = []
  for (const item of raw) {
    if (item == null || typeof item !== 'object') continue
    const a = item as Partial<TyShelfAlbum>
    if (a.id == null || (typeof a.id !== 'number' && typeof a.id !== 'string')) continue
    if (typeof a.title !== 'string') continue
    out.push({
      id: a.id,
      title: a.title,
      cover_url: typeof a.cover_url === 'string' ? a.cover_url : '',
      author: typeof a.author === 'string' ? a.author : '',
      teller: typeof a.teller === 'string' ? a.teller : '',
      type: typeof a.type === 'string' ? a.type : '',
      count: typeof a.count === 'number' ? a.count : 0,
      status: typeof a.status === 'number' ? a.status : 1,
      addedAt: typeof a.addedAt === 'number' ? a.addedAt : 0,
    })
  }
  return out
}

/** 只从存储读一次（幂等）；读回与内存新收藏按 id 去重合并，新收藏在前 */
const load = () => {
  if (loaded || loading) return
  loading = true
  void getData<unknown>(storageDataPrefix.audiobookShelf)
    .then(raw => {
      if (raw == null) return
      const stored = sanitizeStored(raw)
      const fresh = shelf.filter(s => !stored.some(x => sameId(x.id, s.id)))
      shelf = [...fresh, ...stored]
    })
    .catch(() => {
      // 存储读失败按空书架继续
    })
    .finally(() => {
      loaded = true
      loading = false
      notify()
    })
}

/** 是否已收藏（首次订阅触发读盘，读回前恒 false） */
export const isFavorited = (albumId: number | string): boolean =>
  shelf.some(a => sameId(a.id, albumId))

/**
 * 收藏 / 取消收藏切换：新收藏插头部、按 id 去重；写入口同步换快照再通知，落盘异步。
 * 返回切换后的收藏态（true=已收藏）。
 */
export const toggleFavorite = (album: TyShelfAlbumInput): boolean => {
  const existed = shelf.some(a => sameId(a.id, album.id))
  if (existed) {
    shelf = shelf.filter(a => !sameId(a.id, album.id))
  } else {
    shelf = [{ ...album, addedAt: Date.now() }, ...shelf]
  }
  void saveData(storageDataPrefix.audiobookShelf, shelf).catch(() => {
    // 落盘失败不打断操作：书架在本机内存里仍有效
  })
  notify()
  return !existed
}

/** 书架快照（同步、引用稳定：只有读回/收藏变动才换新数组） */
export const getShelfSnapshot = (): TyShelfAlbum[] => shelf

/** 订阅书架变化（订阅即触发一次读盘） */
export const subscribeShelf = (listener: Listener): (() => void) => {
  listeners.add(listener)
  load()
  return () => {
    listeners.delete(listener)
  }
}
