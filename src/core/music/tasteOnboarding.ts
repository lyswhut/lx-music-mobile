import AsyncStorage from '@react-native-async-storage/async-storage'

export interface TasteSeed {
  artists: string[]
  genres: string[]
}

export const STARTER_ARTISTS: readonly string[] = [
  '周杰伦', '陈奕迅', '林俊杰', '王菲', '孙燕姿', '邓紫棋', '五月天', '毛不易',
  'Taylor Swift', 'Adele', 'Ed Sheeran', 'Billie Eilish', 'Coldplay', 'The Weeknd',
  '宇多田光', '米津玄師', 'YOASOBI', 'IU', 'BLACKPINK', 'BTS',
  '久石让', '坂本龙一', 'Yiruma', 'Ludovico Einaudi',
]

export const STARTER_GENRES: readonly string[] = [
  '流行', '摇滚', '民谣', '说唱', 'R&B', '电音', '爵士', '古典', '国风', '乡村', '蓝调', '独立音乐',
]

const key = 'yuyin.taste.seed'
let cache: TasteSeed = { artists: [], genres: [] }
const validLabels = (labels: unknown) => Array.isArray(labels) && labels.every(label => typeof label == 'string' && label.trim())

export const getTasteSeedSync = () => cache

export const loadTasteSeed = async(): Promise<TasteSeed> => {
  const before = cache
  const value = await AsyncStorage.getItem(key)
  // A save that finished during the initial read takes precedence.
  if (cache !== before) return cache
  const seed: TasteSeed | null = value == null ? { artists: [], genres: [] } : JSON.parse(value)
  if (!seed || !validLabels(seed.artists) || !validLabels(seed.genres)) throw new Error('Invalid taste seed')
  cache = seed
  return cache
}

export const saveTasteSeed = async(seed: TasteSeed): Promise<void> => {
  const next = { artists: [...new Set(seed.artists)], genres: [...new Set(seed.genres)] }
  await AsyncStorage.setItem(key, JSON.stringify(next))
  cache = next
}
