import { PLAYBACK_SOURCE_ORDER } from '@/config/constant'

type Source = LX.OnlineSource | 'all'
export const orderSources = (sources: Source[]): Source[] => {
  const preferred: readonly Source[] = PLAYBACK_SOURCE_ORDER
  return ['all', ...preferred.filter(id => sources.includes(id)), ...sources.filter(id => !preferred.includes(id))]
}

// Keep platform order when multiple results have the same relevance rank.
export const interleave = <T>(lists: T[][]) => {
  const merged: T[] = []
  const max = Math.max(...lists.map(list => list.length))
  for (let i = 0; i < max; i++) {
    for (const list of lists) {
      if (i < list.length) merged.push(list[i])
    }
  }
  return merged
}

export type SearchType = 'best' | 'artist' | 'album' | 'music' | 'songlist'

export interface InitState {
  searchText: string
  historyList: string[]
}

const state: InitState = {
  searchText: '',
  historyList: [],
}


export default state
