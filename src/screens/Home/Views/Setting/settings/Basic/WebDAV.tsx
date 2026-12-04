import AsyncStorage from '@react-native-async-storage/async-storage'
import TrackPlayer from 'react-native-track-player'
import { initial as initializePlayer, isInitialized } from '@/plugins/player'
import { memo, useCallback, useEffect, useMemo, useState } from 'react'
import { Pressable, StyleSheet, TextInput, View } from 'react-native'
import Text from '@/components/common/Text'
import Section from '../../components/Section'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'

const CONFIG_KEY = '@webdav_config_v1'
const ROOT = '/Music'
const LIBRARY = `${ROOT}/library`
const CACHE = `${ROOT}/cache`
const METADATA = `${ROOT}/metadata`

interface WebDavConfig {
  url: string
  username: string
  password: string
}
interface RemoteEntry {
  name: string
  path: string
  directory: boolean
  size: number
}
const emptyConfig: WebDavConfig = { url: '', username: '', password: '' }

const xmlDecode = (value: string) => value.replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
const getTag = (xml: string, name: string) => {
  const match = new RegExp(`<(?:[\\w.-]+:)?${name}\\b[^>]*>([\\s\\S]*?)<\\/(?:[\\w.-]+:)?${name}\\s*>`, 'i').exec(xml)
  return match ? xmlDecode(match[1].replace(/<[^>]+>/g, '').trim()) : ''
}
const cleanPath = (path: string) => `/${path.split('/').filter(segment => segment && segment !== '.' && segment !== '..').join('/')}`
const encodePath = (path: string) => cleanPath(path).split('/').map(segment => encodeURIComponent(segment)).join('/')
const normalizeBaseUrl = (value: string) => value.trim().replace(/\/+$/, '')
const authHeader = (config: WebDavConfig) => `Basic ${Buffer.from(`${config.username}:${config.password}`).toString('base64')}`
const requestUrl = (config: WebDavConfig, path: string) => `${normalizeBaseUrl(config.url)}${encodePath(path)}`

const request = async(config: WebDavConfig, path: string, method: string, headers: Record<string, string> = {}, body?: string) => {
  const response = await fetch(requestUrl(config, path), {
    method,
    headers: { Authorization: authHeader(config), ...headers },
    body,
  })
  if (!response.ok && response.status !== 207) throw new Error(`${method} ${path}: HTTP ${response.status}`)
  return response
}

const ensureDirectory = async(config: WebDavConfig, path: string) => {
  let current = ''
  for (const segment of cleanPath(path).split('/').filter(Boolean)) {
    current += `/${segment}`
    const response = await fetch(requestUrl(config, current), {
      method: 'MKCOL',
      headers: { Authorization: authHeader(config) },
    })
    if (!response.ok && response.status !== 405 && response.status !== 301 && response.status !== 302) {
      throw new Error(`创建 WebDAV 目录失败 (${current}): HTTP ${response.status}`)
    }
  }
}

const listDirectory = async(config: WebDavConfig, path: string): Promise<RemoteEntry[]> => {
  const response = await request(config, path, 'PROPFIND', {
    Depth: '1',
    'Content-Type': 'application/xml; charset=utf-8',
  }, '<?xml version="1.0" encoding="utf-8" ?><d:propfind xmlns:d="DAV:"><d:prop><d:displayname/><d:getcontentlength/><d:resourcetype/></d:prop></d:propfind>')
  const xml = await response.text()
  const blocks = xml.match(/<(?:[\w.-]+:)?response\b[\s\S]*?<\/(?:[\w.-]+:)?response\s*>/gi) ?? []
  const currentPath = cleanPath(path).replace(/\/$/, '')
  const entries = blocks.map((block): RemoteEntry | null => {
    const href = getTag(block, 'href')
    const displayName = getTag(block, 'displayname')
    const responseUrl = href ? new URL(href, normalizeBaseUrl(config.url)) : null
    const nameFromHref = responseUrl?.pathname.split('/').filter(Boolean).pop() ?? ''
    const name = displayName || decodeURIComponent(nameFromHref)
    if (!name || cleanPath(`${currentPath}/${name}`) === currentPath) return null
    const resourceType = /<(?:[\w.-]+:)?collection\s*\/?\s*>/i.test(block)
    return {
      name,
      path: cleanPath(`${currentPath}/${name}`),
      directory: resourceType,
      size: Number(getTag(block, 'getcontentlength')) || 0,
    }
  }).filter((entry): entry is RemoteEntry => entry != null)
  return entries.sort((a, b) => Number(b.directory) - Number(a.directory) || a.name.localeCompare(b.name))
}

const RemoteButton = memo(({ label, onPress, disabled = false }: { label: string, onPress: () => void, disabled?: boolean }) => {
  const [focused, setFocused] = useState(false)
  return (
    <Pressable
      focusable
      onPress={onPress}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      disabled={disabled}
      style={[styles.button, focused && styles.focused, disabled && styles.disabled]}>
      <Text size={14}>{label}</Text>
    </Pressable>
  )
})

export default memo(() => {
  const theme = useTheme()
  const cacheSize = useSettingValue('player.cacheSize')
  const [config, setConfig] = useState<WebDavConfig>(emptyConfig)
  const [path, setPath] = useState(LIBRARY)
  const [entries, setEntries] = useState<RemoteEntry[]>([])
  const [message, setMessage] = useState('填写 WebDAV 服务器和账号后连接')
  const [busy, setBusy] = useState(false)

  const inputStyle = useMemo(() => [styles.input, { backgroundColor: theme['c-primary-input-background'], color: theme['c-primary-font'] }], [theme])

  useEffect(() => {
    void AsyncStorage.getItem(CONFIG_KEY).then((value) => {
      if (!value) return
      try { setConfig({ ...emptyConfig, ...JSON.parse(value) as WebDavConfig }) } catch { setMessage('已保存的 WebDAV 配置无法读取') }
    })
  }, [])

  const saveConfig = useCallback((next: WebDavConfig) => {
    setConfig(next)
    void AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(next))
  }, [])

  const refresh = useCallback(async(targetPath = path) => {
    const currentConfig = { ...config, url: normalizeBaseUrl(config.url) }
    if (!/^https?:\/\//i.test(currentConfig.url)) {
      setMessage('请输入以 http:// 或 https:// 开头的 WebDAV 地址')
      return
    }
    setBusy(true)
    setMessage('正在连接 WebDAV…')
    try {
      await Promise.all([LIBRARY, CACHE, METADATA].map(folder => ensureDirectory(currentConfig, folder)))
      const nextEntries = await listDirectory(currentConfig, targetPath)
      setEntries(nextEntries)
      setPath(targetPath)
      // 目录索引缓存只写入 WebDAV，不写入歌曲或缓存文件到设备本地。
      const cacheResponse = await request(currentConfig, `${CACHE}/library-index.json`, 'PUT', {
        'Content-Type': 'application/json; charset=utf-8',
      }, JSON.stringify({ updatedAt: Date.now(), path: targetPath, entries: nextEntries }))
      await cacheResponse.text().catch(() => '')
      setMessage(`已连接：${nextEntries.length} 项 · 索引已缓存到 WebDAV`)
      await AsyncStorage.setItem(CONFIG_KEY, JSON.stringify(currentConfig))
      setConfig(currentConfig)
    } catch (error) {
      setMessage(`WebDAV 操作失败：${(error as Error).message}`)
    } finally {
      setBusy(false)
    }
  }, [config, path])

  const playEntry = useCallback(async(entry: RemoteEntry) => {
    setBusy(true)
    setMessage(`正在打开：${entry.name}`)
    try {
      if (!isInitialized()) {
        await initializePlayer({
          volume: 1,
          playRate: 1,
          cacheSize: cacheSize ? Number.parseInt(cacheSize, 10) : 0,
          isHandleAudioFocus: true,
          isEnableAudioOffload: false,
        })
      }
      await TrackPlayer.reset()
      await TrackPlayer.add({
        id: entry.path,
        url: requestUrl(config, entry.path),
        title: entry.name.replace(/\.[^.]+$/, ''),
        artist: 'WebDAV',
        headers: { Authorization: authHeader(config) },
      })
      await TrackPlayer.play()
      setMessage(`正在播放：${entry.name}`)
    } catch (error) {
      setMessage(`播放失败：${(error as Error).message}`)
    } finally {
      setBusy(false)
    }
  }, [cacheSize, config])

  const openEntry = (entry: RemoteEntry) => {
    if (entry.directory) {
      setPath(entry.path)
      void refresh(entry.path)
    } else if (/\.(mp3|m4a|aac|flac|wav|ogg|opus|ape|wma)$/i.test(entry.name)) {
      void playEntry(entry)
    }
  }

  return (
    <Section title="WebDAV 音乐库（Android TV）">
      <View style={styles.form}>
        <Text size={13}>服务器地址（WebDAV）</Text>
        <TextInput value={config.url} onChangeText={url => saveConfig({ ...config, url })} placeholder="https://example.com/dav" autoCapitalize="none" autoCorrect={false} keyboardType="url" style={inputStyle} />
        <Text size={13}>用户名</Text>
        <TextInput value={config.username} onChangeText={username => saveConfig({ ...config, username })} autoCapitalize="none" autoCorrect={false} style={inputStyle} />
        <Text size={13}>密码</Text>
        <TextInput value={config.password} onChangeText={password => saveConfig({ ...config, password })} secureTextEntry style={inputStyle} />
        <Text size={12}>音乐：/Music/library　缓存索引：/Music/cache　元数据：/Music/metadata</Text>
        <Text size={12}>使用 Basic 认证。账号信息仅保存在本机设置中；音乐通过 WebDAV URL 直接流式播放。</Text>
        <View style={styles.actions}>
          <RemoteButton label={busy ? '请稍候…' : '连接并读取音乐库'} onPress={() => { void refresh(LIBRARY) }} disabled={busy} />
          {path !== LIBRARY && <RemoteButton label="返回上级目录" onPress={() => { const parent = path.substring(0, path.lastIndexOf('/')) || LIBRARY; void refresh(parent) }} disabled={busy} />}
        </View>
        <Text size={13}>{message}</Text>
        {entries.map(entry => (
          <Pressable key={entry.path} focusable onPress={() => openEntry(entry)} disabled={busy} style={({ focused }) => [styles.row, focused && styles.focused]}>
            <Text size={14}>{entry.directory ? '📁 ' : '♫ '}{entry.name}</Text>
            {!entry.directory && <Text size={11}>{entry.size ? `${(entry.size / 1024 / 1024).toFixed(1)} MiB` : ''}</Text>}
          </Pressable>
        ))}
      </View>
    </Section>
  )
})

const styles = StyleSheet.create({
  form: { paddingHorizontal: 20, paddingVertical: 8, gap: 7 },
  input: { minHeight: 42, borderRadius: 5, paddingHorizontal: 10, maxWidth: 560 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', marginVertical: 6 },
  button: { minHeight: 42, justifyContent: 'center', paddingHorizontal: 14, marginRight: 10, marginBottom: 8, borderRadius: 5, backgroundColor: '#343a40' },
  row: { minHeight: 48, paddingHorizontal: 12, justifyContent: 'center', borderRadius: 4, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#777' },
  focused: { borderWidth: 2, borderColor: '#55aaff', backgroundColor: '#26384a' },
  disabled: { opacity: 0.5 },
})
