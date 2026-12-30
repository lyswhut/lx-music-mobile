import { PLAYBACK_SOURCE_ORDER } from '@/config/constant'
import music from '@/utils/musicSdk'

export declare type Source = LX.OnlineSource

export declare interface BoardItem {
  id: string
  name: string
  bangid: string
}
export declare interface Board {
  list: BoardItem[]
  source: LX.OnlineSource
}
type Boards = Partial<Record<LX.OnlineSource, Board>>

export declare interface ListDetailInfo {
  list: LX.Music.MusicInfoOnline[]
  total: number
  maxPage: number
  page: number
  source: LX.OnlineSource | null
  limit: number
  key: string | null
  id: string
}

export interface InitState {
  sources: LX.OnlineSource[]
  boards: Boards
  listDetailInfo: ListDetailInfo
}

const available = music.sources.map(s => s.id as Source).filter(id => music[id].leaderboard?.getBoards)
const preferred: readonly Source[] = PLAYBACK_SOURCE_ORDER

const state: InitState = {
  sources: [
    ...preferred.filter(id => available.includes(id)),
    ...available.filter(id => !preferred.includes(id)),
  ],
  boards: {},
  listDetailInfo: {
    list: [],
    total: 0,
    page: 1,
    maxPage: 1,
    limit: 30,
    key: null,
    source: null,
    id: '',
  },
}

export default state
