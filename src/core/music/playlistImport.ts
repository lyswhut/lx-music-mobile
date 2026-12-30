import { addListMusics, createUserList, removeUserList } from '@/core/list'
import { getListDetail, getListDetailAll } from '@/core/songlist'
import listState from '@/store/list/state'
import settingState from '@/store/setting/state'
import { httpFetch } from '@/utils/request'

export interface ParsedPlaylistRef {
  source: 'wy' | 'tx' | 'kg'
  id: string
}

export const parsePlaylistLink = (input: string): ParsedPlaylistRef | null => {
  const text = input.replace(/\\([&*])/g, '$1').replace(/&amp;/gi, '&')
  const link = /(?:^|[^\w.@/-])(?:https?:\/\/)?((?:[\w-]+\.)*(?:music\.163\.com|y\.qq\.com|kugou\.com))\/([\w./?&=#%+*-]+)/i.exec(text)
  const route = link ? link[2] : /(?:^|\s)\/?((?:playlist\/|details\/(?:taoge|playlist)\.html\?)[\w./?&=#%+*-]+)/i.exec(text)?.[1]
  if (!route) return null

  if (link && /(?:^|\.)kugou\.com$/i.test(link[1])) {
    const collection = /[?&](?:global_specialid|global_collection_id)=(collection_\w+)(?:[&#]|$)/i.exec(route)
    if (collection) return { source: 'kg', id: collection[1] }
    const special = /^yy\/special\/single\/([1-9]\d*)\.html(?:[?#]|$)/i.exec(route)
    return special ? { source: 'kg', id: 'id_' + special[1] } : null
  }

  const isQQ = link ? /y\.qq\.com$/i.test(link[1]) : /^details\//i.test(route)
  const source = isQQ ? 'tx' : 'wy'
  const [path, query] = route.replace(/\.+$/, '').split('?')
  const playlist = /(?:^|\/)playlist\/([1-9]\d*)(?:\.html)?(?:[/#]|$)/i.exec(path)
  if (playlist) return { source, id: playlist[1] }

  const page = isQQ ? /(?:^|\/)details\/(?:taoge|playlist)\.html$/i : /(?:^|\/)playlist\/?$/i
  if (!query || !page.test(path)) return null
  const param = /(?:^|&)id=([1-9]\d*)(?:[&#]|$)/i.exec(query)
  return param ? { source, id: param[1] } : null
}

const resolveShortLink = async(input: string) => {
  const short = /(?:^|[^\w.@/-])(?:https?:\/\/)?((?:163cn\.tv|c6\.y\.qq\.com|t\d*\.kugou\.com)\/[\w./?&=%+-]+)/i.exec(input)
  if (!short) return null
  const url = `https://${short[1].replace(/\.+$/, '')}`
  for (const method of ['head', 'get']) {
    let response
    try {
      response = await httpFetch(url, { method }).promise
    } catch (error) {
      if (method == 'head') continue
      throw error
    }
    const ref = response.url && parsePlaylistLink(response.url)
    if (ref) return ref
  }
  return null
}

export const importExternalPlaylist = async(input: string): Promise<{ id: string, name: string, count: number }> => {
  const ref = parsePlaylistLink(input) ?? await resolveShortLink(input)
  if (!ref) throw new Error('playlist_import_invalid')

  const { info } = await getListDetail(ref.id, ref.source, 1, true)
  const name = info.name?.trim()
  if (!name) throw new Error('playlist_import_failed')
  const tracks = await getListDetailAll(ref.source, ref.id)
  if (!tracks.length) throw new Error('playlist_import_failed')

  const id = `userlist_${Date.now()}`
  await createUserList(listState.userList.length, [{ id, name, locationUpdateTime: null }])
  try {
    const count = await addListMusics(id, tracks, settingState.setting['list.addMusicLocationType'])
    return { id, name, count }
  } catch (error) {
    await removeUserList([id])
    throw error
  }
}
