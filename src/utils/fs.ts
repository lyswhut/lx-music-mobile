import { NativeModules, Platform } from 'react-native'
import RNFS from 'react-native-fs'
import type * as AndroidFS from 'react-native-file-system'

type GzipTransform = (data: Uint8Array) => Uint8Array
const getPako = (): Record<'gzip' | 'ungzip', GzipTransform> => require('pako')
type IOSFileSystem = typeof AndroidFS.AndroidScoped & Partial<Pick<typeof AndroidFS.FileSystem, 'gzipFile' | 'unGzipFile' | 'gzipString' | 'unGzipString'>>

// 这个包在加载时就会调用 FileSystemModule.getConstants()，iOS 不能导入。
// eslint-disable-next-line @typescript-eslint/no-var-requires
const android = Platform.OS === 'android' ? require('react-native-file-system') as typeof AndroidFS : null
const ios = NativeModules.LXFileSystemModule as IOSFileSystem | undefined

export interface FileType extends AndroidFS.FileType {
  type?: 'directory' | 'file'
}

export const extname = (name: string) => name.lastIndexOf('.') > 0 ? name.substring(name.lastIndexOf('.') + 1) : ''

export const temporaryDirectoryPath = android ? android.Dirs.CacheDir : RNFS.CachesDirectoryPath
export const externalStorageDirectoryPath = android ? android.Dirs.SDCardDir : RNFS.DocumentDirectoryPath
export const privateStorageDirectoryPath = android ? android.Dirs.DocumentDir : RNFS.DocumentDirectoryPath

export const getExternalStoragePaths = async(is_removable?: boolean) => android
  ? android.getExternalStoragePaths(is_removable)
  : [RNFS.DocumentDirectoryPath]

const picker = android ? android.AndroidScoped : ios
const getPicker = () => {
  if (!picker) throw new Error('Unsupported on this platform')
  return picker
}
export const selectManagedFolder = async(isPersist = false) => getPicker().openDocumentTree(isPersist)
export const selectFile = async(options: AndroidFS.OpenDocumentOptions) => getPicker().openDocument(options)
export const removeManagedFolder = async(path: string) => getPicker().releasePersistableUriPermission(path)
export const getManagedFolders = async(): Promise<string[]> => picker ? picker.getPersistedUriPermissions() : []
export const getPersistedUriList = getManagedFolders

const cleanPath = (path: string) => {
  if (!path.startsWith('file://')) return path
  // decodeURI 会保留 URL 分隔符，但本地文件名里的 # 和 ? 需要还原。
  return decodeURI(path.slice(7).replace(/%23|%3F/gi, decodeURIComponent))
}

const mimeTypes: Record<string, string> = {
  mp3: 'audio/mpeg',
  flac: 'audio/flac',
  m4a: 'audio/mp4',
  wav: 'audio/wav',
  ogg: 'audio/ogg',
  aac: 'audio/aac',
  alac: 'audio/alac',
  aiff: 'audio/aiff',
  js: 'application/javascript',
  json: 'application/json',
}

const toFileType = (item: RNFS.ReadDirItem | RNFS.StatResult): FileType => {
  const path = item.path
  const name = item.name ?? path.slice(path.lastIndexOf('/') + 1)
  const isDirectory = item.isDirectory()
  return {
    path,
    name,
    size: item.size,
    lastModified: Number(item.mtime ?? 0),
    type: isDirectory ? 'directory' : 'file',
    isDirectory,
    isFile: item.isFile(),
    canRead: true,
    mimeType: isDirectory ? '' : mimeTypes[extname(name).toLowerCase()] ?? 'application/octet-stream',
    data: '',
  }
}

export const readDir = async(path: string): Promise<FileType[]> => android
  ? android.FileSystem.ls(path)
  : (await RNFS.readDir(cleanPath(path))).map(toFileType)

export const stat = async(path: string): Promise<FileType> => android
  ? android.FileSystem.stat(path)
  : toFileType(await RNFS.stat(cleanPath(path)))

export const unlink = async(path: string) => {
  if (android) return android.FileSystem.unlink(path)
  try {
    await RNFS.unlink(cleanPath(path))
    return true
  } catch (error) {
    // 启动时会清理可能尚未创建的临时目录。
    if ((error as NodeJS.ErrnoException).code == 'ENOENT') return false
    throw error
  }
}

export const mkdir = async(path: string) => {
  if (android) return android.FileSystem.mkdir(path)
  const dir = cleanPath(path)
  await RNFS.mkdir(dir)
  return stat(dir)
}

export const hash = async(path: string, algorithm: AndroidFS.HashAlgorithm) => android
  ? android.FileSystem.hash(path, algorithm)
  : RNFS.hash(cleanPath(path), algorithm)

export const readFile = async(path: string, encoding?: AndroidFS.Encoding) => android
  ? android.FileSystem.readFile(path, encoding)
  : RNFS.readFile(cleanPath(path), encoding)

export const writeFile = async(path: string, data: string, encoding?: AndroidFS.Encoding) => android
  ? android.FileSystem.writeFile(path, data, encoding)
  : RNFS.writeFile(cleanPath(path), data, encoding)

export const appendFile = async(path: string, data: string, encoding?: AndroidFS.Encoding) => android
  ? android.FileSystem.appendFile(path, data, encoding)
  : RNFS.appendFile(cleanPath(path), data, encoding)

export const existsFile = async(path: string) => android
  ? android.FileSystem.exists(path)
  : RNFS.exists(cleanPath(path))

export const moveFile = async(fromPath: string, toPath: string) => {
  if (android) return android.FileSystem.mv(fromPath, toPath)
  await RNFS.moveFile(cleanPath(fromPath), cleanPath(toPath))
  return true
}

export const rename = async(path: string, name: string) => {
  if (android) return android.FileSystem.rename(path, name)
  const source = cleanPath(path)
  return moveFile(source, source.slice(0, source.lastIndexOf('/') + 1) + name)
}

const transformFile = async(fromPath: string, toPath: string, transform: GzipTransform) => {
  const data = Buffer.from(await RNFS.readFile(fromPath, 'base64'), 'base64')
  await RNFS.writeFile(toPath, Buffer.from(transform(data)).toString('base64'), 'base64')
}

export const gzipFile = async(fromPath: string, toPath: string) => {
  if (android) return android.FileSystem.gzipFile(fromPath, toPath)
  const source = cleanPath(fromPath)
  const target = cleanPath(toPath)
  if (ios?.gzipFile) return ios.gzipFile(source, target)
  return transformFile(source, target, getPako().gzip)
}

export const unGzipFile = async(fromPath: string, toPath: string) => {
  if (android) return android.FileSystem.unGzipFile(fromPath, toPath)
  const source = cleanPath(fromPath)
  const target = cleanPath(toPath)
  if (ios?.unGzipFile) return ios.unGzipFile(source, target)
  return transformFile(source, target, getPako().ungzip)
}

export const gzipString = async(data: string, encoding: AndroidFS.Encoding = 'utf8') => {
  if (android) return android.FileSystem.gzipString(data, encoding)
  if (ios?.gzipString) return ios.gzipString(data, encoding)
  return Buffer.from(getPako().gzip(Buffer.from(data, encoding))).toString('base64')
}

export const unGzipString = async(data: string, encoding: AndroidFS.Encoding = 'utf8') => {
  if (android) return android.FileSystem.unGzipString(data, encoding)
  if (ios?.unGzipString) return ios.unGzipString(data, encoding)
  return Buffer.from(getPako().ungzip(Buffer.from(data, 'base64'))).toString(encoding)
}

export const downloadFile = (url: string, path: string, options: Omit<RNFS.DownloadFileOptions, 'fromUrl' | 'toFile'> = {}) => {
  if (android && !options.headers) {
    options.headers = {
      'User-Agent': 'Mozilla/5.0 (Linux; Android 10; Pixel 3) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/79.0.3945.79 Mobile Safari/537.36',
    }
  }
  return RNFS.downloadFile({
    fromUrl: url,
    toFile: android ? path : cleanPath(path),
    ...options,
  })
}

export const stopDownload = (jobId: number) => {
  RNFS.stopDownload(jobId)
}
