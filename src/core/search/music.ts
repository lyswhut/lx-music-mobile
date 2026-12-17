import searchMusicState, { type Source } from '@/store/search/music/state'
import actions, { mergeResults, type SearchResult } from '@/store/search/music/action'
import musicSdk from '@/utils/musicSdk'
import { deduplicationList, toNewMusicInfo } from '@/utils'

type Song = LX.Music.MusicInfoOnline

export const search = async(text: string, page: number, source: Source, onFirst?: (songs: Song[]) => void): Promise<Song[]> => {
  const info = searchMusicState.listInfos[source]!
  const key = `${page}__${text}`
  info.key = key
  const request = async(id: LX.OnlineSource): Promise<SearchResult> => {
    const result = await musicSdk[id].musicSearch.search(text, page, info.limit)
    return { ...result, list: result.list.map((song: unknown) => toNewMusicInfo(song) as Song) }
  }
  if (source != 'all') {
    const result = await request(source)
    if (info.key != key) return []
    return actions.setListInfo(result, page, text)
  }

  // Batch fast responses so the first few rows don't jump as each platform finishes.
  const sources = searchMusicState.sources.filter((id): id is LX.OnlineSource => id != 'all' &&
    (page == 1 || searchMusicState.maxPages[id]! >= page))
  const ready: SearchResult[] = []
  let preview: ReturnType<typeof setTimeout> | undefined
  await Promise.allSettled(sources.map(async(id, index) => {
    const result = await request(id)
    ready[index] = result
    if (onFirst && preview == null && result.list.length) {
      preview = setTimeout(() => {
        if (info.key == key) onFirst(deduplicationList(mergeResults(ready.filter(Boolean), text)))
      }, 350)
    }
  }))
  clearTimeout(preview)
  if (info.key != key) return []
  const results = ready.filter(Boolean)
  if (!results.length) throw new Error('No music platform responded')
  actions.setSearchText(text)
  return actions.setListInfo(results, page, text)
}
