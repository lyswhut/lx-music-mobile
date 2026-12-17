import { Platform } from 'react-native'
import { httpGet } from '@/utils/request'
import { homepage, name } from '../../package.json'
import { downloadFile, hash, temporaryDirectoryPath } from '@/utils/fs'
import { getSupportedAbis, installApk } from '@/utils/nativeModules/utils'
import { APP_PROVIDER_NAME } from '@/config/constant'

const androidBase = 'https://comic.fenda.cc/yuntone'
const repo = homepage.slice('https://github.com/'.length)
const address = [
  'https://raw.githubusercontent.com/' + repo + '/master/publish/version.json',
  'https://cdn.jsdelivr.net/gh/' + repo + '@master/publish/version.json',
]


const request = async(url, retryNum = 0) => {
  return new Promise((resolve, reject) => {
    httpGet(url, {
      timeout: 10000,
    }, (err, resp, body) => {
      if (err || resp.statusCode != 200) {
        ++retryNum >= 3
          ? reject(err || new Error(resp.statusMessage || resp.statusCode))
          : request(url, retryNum).then(resolve).catch(reject)
      } else resolve(body)
    })
  })
}

const getDirectInfo = async(url) => {
  return request(url).then(info => {
    if (info.version == null) throw new Error('failed')
    return info
  })
}

export const getVersionInfo = async(index = 0) => {
  if (Platform.OS == 'android') {
    const { version, desc, sha256 } = await getDirectInfo(androidBase + '/android.json')
    if (typeof version != 'string' || !/^\d+\.\d+\.\d+$/.test(version) || typeof desc != 'string') {
      throw new Error('无效的更新公告')
    }
    const abi = (await getSupportedAbis()).find(abi => sha256?.[abi])
    if (!abi || !/^[a-f0-9]{64}$/.test(sha256[abi])) throw new Error('没有匹配的安装包')
    return { version, desc, apk: { abi, sha256: sha256[abi] } }
  }
  return getDirectInfo(address[index]).catch(async(err) => {
    index++
    if (index >= address.length) throw err
    return getVersionInfo(index)
  })
}

const savePath = temporaryDirectoryPath + '/' + name + '.apk'

export const downloadNewVersion = async(release, onDownload) => {
  const { version, apk } = release
  const url = `${androidBase}/${name}-v${version}-${apk.abi}.apk`
  const { promise } = downloadFile(url, savePath, {
    progressInterval: 500,
    connectionTimeout: 20000,
    readTimeout: 30000,
    begin({ contentLength }) {
      onDownload(contentLength, 0)
    },
    progress({ contentLength, bytesWritten }) {
      onDownload(contentLength, bytesWritten)
    },
  })
  const { statusCode, bytesWritten } = await promise
  if (statusCode != 200 || !bytesWritten || await hash(savePath, 'sha256') != apk.sha256) {
    throw new Error('安装包校验失败')
  }
}

export const updateApp = () => installApk(savePath, APP_PROVIDER_NAME)
