import { NativeModules, Platform } from 'react-native'
import type * as AndroidMedia from 'react-native-local-media-metadata'
import { temporaryDirectoryPath, readDir, unlink, extname } from '@/utils/fs'

const iosExtensions = new Set(['mp3', 'flac', 'm4a', 'aac', 'wav', 'ogg', 'alac', 'aiff'])
export type MusicMetadata = AndroidMedia.MusicMetadata
export interface MusicMetadataFull extends Omit<AndroidMedia.MusicMetadataFull, 'type' | 'ext'> {
  type: string
  ext: string
}

interface LocalMedia extends Pick<typeof AndroidMedia, 'writeMetadata' | 'writePic' | 'writeLyric'> {
  readMetadata: (filePath: string) => Promise<MusicMetadataFull | null>
  readPic: (filePath: string, cacheDir: string) => Promise<string | null>
  readLyric: (filePath: string, isReadLrcFile?: boolean) => Promise<string | null>
}
const media = (Platform.OS == 'ios'
  ? NativeModules.LXLocalMediaModule
  : require('react-native-local-media-metadata')) as Partial<LocalMedia> | undefined

const getMethod = <K extends keyof LocalMedia>(name: K) => {
  const method = media?.[name]
  if (!method) throw new Error(`LXLocalMediaModule.${name} unavailable`)
  return method
}

export const readMetadata = async(filePath: string): Promise<MusicMetadataFull | null> => {
  return media?.readMetadata ? media.readMetadata(filePath) : null
}
export const writeMetadata = async(filePath: string, metadata: MusicMetadata, isOverwrite = false) => getMethod('writeMetadata')(filePath, metadata, isOverwrite)
export const writePic = async(filePath: string, picPath: string) => getMethod('writePic')(filePath, picPath)
export const readLyric = async(filePath: string, isReadLrcFile = true) => {
  const read = getMethod('readLyric')
  const lyric = Platform.OS == 'ios' ? await read(filePath) : await read(filePath, isReadLrcFile)
  return lyric ?? ''
}
export const writeLyric = async(filePath: string, lyric: string) => getMethod('writeLyric')(filePath, lyric)

let cleared = false
const picCachePath = temporaryDirectoryPath + '/local-media-metadata'

export const scanAudioFiles = async(dirPath: string) => {
  const files = await readDir(dirPath)
  return files.filter(file => {
    if (Platform.OS == 'ios') return file.isFile && iosExtensions.has(extname(file.name).toLowerCase())
    return file.mimeType?.startsWith('audio/') || extname(file.name) === 'ogg'
  })
}

const clearPicCache = async() => {
  await unlink(picCachePath)
  cleared = true
}

export const readPic = async(filePath: string): Promise<string> => {
  const read = getMethod('readPic')
  if (!cleared) await clearPicCache()
  return await read(filePath, picCachePath) ?? ''
}

