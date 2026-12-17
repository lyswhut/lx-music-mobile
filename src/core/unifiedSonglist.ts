import { getList } from '@/core/songlist'
import { interleave } from '@/store/search/state'
import { type ListInfoItem, type TagInfo } from '@/store/songlist/state'
import musicSdk from '@/utils/musicSdk'

export const CURATED_MOODS = [
  { id: 'featured', tags: [] },
  { id: 'mandopop', tags: ['华语'] },
  { id: 'late_night', tags: ['夜晚', '治愈', '安静'] },
  { id: 'upbeat', tags: ['轻快', '快乐', '活力', '运动'] },
  { id: 'guofeng', tags: ['古风', '古典民乐'] },
  { id: 'western', tags: ['欧美'] },
  { id: 'jkpop', tags: ['日韩', '日语', '韩语'] },
  { id: 'instrumental', tags: ['纯音乐', '轻音乐', '助眠', '钢琴'] },
] as const

export type MoodId = typeof CURATED_MOODS[number]['id']
export type PlaylistSort = 'popular' | 'newest'
export interface PlaylistFilters {
  moodId: MoodId
  sort: PlaylistSort
  customTag?: string
}

// wy 的分类接口接受 new，虽然旧版排序菜单只列出 hot。
const sorts = {
  wy: { popular: 'hot', newest: 'new' },
  tx: { popular: '3', newest: '2' },
  kg: { popular: '6', newest: '7' },
  kw: { popular: 'hot', newest: 'new' },
}
type Source = keyof typeof sorts
const aliases: Record<string, string[]> = {
  华语: ['国语', '华语流行', '内地'],
  欧美: ['英语', '欧美流行'],
  日语: ['日系', '日本', 'J-Pop'],
  韩语: ['韩国', '韩流', 'K-Pop'],
  古风: ['国风', '中国风'],
  说唱: ['嘻哈', 'Hip-Hop', 'Rap'],
  电子: ['电音', 'EDM'],
  'R&B': ['R&B/Soul', '节奏布鲁斯'],
  轻音乐: ['纯音乐', '器乐'],
  夜晚: ['深夜', '夜间'],
  驾车: ['开车', '车载'],
  运动: ['健身', '跑步'],
  学习: ['专注', '读书'],
  快乐: ['欢快', '开心'],
  影视原声: ['影视', '原声', 'OST'],
  ACG: ['动漫', '二次元'],
}

const normalize = (value: string) => value.normalize('NFKC').toLowerCase().replace(/[\s\p{P}\p{S}]/gu, '')
const catalogs = new Map<Source, Promise<Map<string, string>>>()

const loadCatalog = async(source: Source) => {
  // 只请求分类目录，避免额外的热门标签页失败连带丢失可用分类。
  const tags: TagInfo['tags'] = source == 'kg'
    ? (await musicSdk.kg.songList.getTags()).tags
    : await musicSdk[source].songList.getTag()
  const ids = new Map<string, string>()
  for (const tag of tags.flatMap(group => group.list)) {
    if (tag?.name && tag.id != null) ids.set(normalize(tag.name), String(tag.id))
  }
  return ids
}

const getCatalog = async(source: Source) => {
  const cached = catalogs.get(source)
  if (cached) return cached
  const request = loadCatalog(source)
  catalogs.set(source, request)
  try {
    return await request
  } catch (error) {
    catalogs.delete(source)
    throw error
  }
}

const resolveTag = async(source: Source, moodId: MoodId, customTag?: string) => {
  if (!customTag && moodId == 'featured') return ''
  const ids = await getCatalog(source)
  // 没有合并的日韩分类时，让两路各取一种语言。
  const names = customTag
    ? [customTag]
    : moodId == 'jkpop' && (source == 'tx' || source == 'kw')
      ? ['日韩', '韩语', '日语']
      : CURATED_MOODS.find(mood => mood.id == moodId)!.tags
  for (const name of names) {
    for (const label of [name, ...(aliases[name] ?? [])]) {
      const id = ids.get(normalize(label))
      if (id) return id
    }
  }
  throw new Error('Playlist category unavailable')
}

const quality = (item: ListInfoItem) => {
  const plays = String(item.play_count ?? 0).replace(/,/g, '')
  const count = parseFloat(plays) * (plays.includes('亿') ? 1e8 : plays.includes('万') ? 1e4 : 1)
  const cover = !item.img ? 0 : /(?:\/|=)(?:100|120|150|180|200)(?:\/|x|y)/.test(item.img) ? 6 : 12
  const clean = item.name.length <= 32 && !/https?:|[!！★]{3}|加群|微信号/i.test(item.name)
  return cover + (clean ? 3 : 0) + Math.log10(1 + (count || 0))
}

// 优先选出同名歌单中质量最好的一份，再交错排列，不改变上一页的位置。
const merge = (previous: ListInfoItem[], lists: ListInfoItem[][], sort: PlaylistSort) => {
  const seen = new Set(previous.map(item => normalize(item.name)))
  const ids = new Set(previous.map(item => item.source + ':' + item.id))
  const best = new Set<ListInfoItem>()
  for (const item of lists.flat().sort((a, b) => quality(b) - quality(a))) {
    const key = normalize(item.name)
    const id = item.source + ':' + item.id
    if (!key || seen.has(key) || ids.has(id)) continue
    best.add(item)
    seen.add(key)
    ids.add(id)
  }
  const ranked = lists.map(list => list.filter(item => best.has(item)).sort((a, b) => {
    if (sort == 'popular') return quality(b) - quality(a)
    if (!!a.img != !!b.img) return a.img ? -1 : 1
    // 无时间字段的分类保留服务端顺序。
    return a.time && b.time ? b.time.localeCompare(a.time) : 0
  })).filter(list => list.length)
  ranked.sort((a, b) => quality(b[0]) - quality(a[0]))
  return [...previous, ...interleave(ranked)]
}

export interface UnifiedPage {
  list: ListInfoItem[]
  nextSources: Source[]
  page: number
  backupStart?: number
}

export const fetchUnifiedPlaylists = async(
  moodId: MoodId, sort: PlaylistSort, page: number, customTag?: string,
  { previous, signal }: { previous?: UnifiedPage, signal?: AbortSignal } = {},
): Promise<UnifiedPage> => {
  let backupStart = previous?.backupStart
  const collect = async(batch: Source[], timeout: number) => {
    let expire!: () => void
    const deadline = new Promise<never>((resolve, reject) => {
      expire = () => { reject(new Error('Playlist request timed out')) }
    })
    let timer = setTimeout(expire, timeout)
    let received = false
    const results = await Promise.allSettled(batch.map(async source => {
      const tag = await Promise.race([resolveTag(source, moodId, customTag), deadline])
      if (signal?.aborted) throw new Error('Playlist request cancelled')
      const current = source == 'kg' || source == 'kw' ? page - backupStart! + 1 : page
      const result = await Promise.race([getList(source, tag, sorts[source][sort], current, true), deadline])
      const list = result.list.filter(item => item?.id && item.name?.trim() && item.total != '0')
      if (!list.length && current == 1) throw new Error('Empty playlist selection')
      // 已有可展示的歌单时，只给其余请求留一个短暂的合并窗口。
      if (list.length && !received) {
        received = true
        clearTimeout(timer)
        timer = setTimeout(expire, 650)
      }
      return { source, list, more: list.length && current * result.limit < result.total }
    }))
    clearTimeout(timer)
    return results.flatMap(result => result.status == 'fulfilled' ? [result.value] : [])
  }

  const before = previous?.list ?? []
  let sources: Source[] = previous?.nextSources ?? ['wy', 'tx']
  // 整页重复时向后再取一页，避免某个源反复返回同一页造成无限请求。
  for (let attempt = 0; ; attempt++, page++) {
    const results = await collect(sources, 4000)
    if (results.length < sources.length && !backupStart && !signal?.aborted) {
      backupStart = page
      results.push(...await collect(['kg', 'kw'], results.length ? 700 : 4000))
    }
    if (!results.length) throw new Error('No playlists available')
    const list = merge(before, results.map(result => result.list), sort)
    sources = results.filter(result => result.more).map(result => result.source)
    if (list.length > before.length || !sources.length) return { list, nextSources: sources, page, backupStart }
    if (attempt) return { list, nextSources: [], page, backupStart }
  }
}
