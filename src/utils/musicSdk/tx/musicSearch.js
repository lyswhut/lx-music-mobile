import { formatPlayTime } from '../../index'
import { getFileQualities } from './utils/quality'
import { formatSingerName } from '../utils'
import { signRequest } from './utils'

export default {
  limit: 50,
  total: 0,
  page: 0,
  allPage: 1,
  successCode: 0,
  musicSearch(str, page, limit, searchType = 0, retryNum = 0) {
    if (retryNum > 5) return Promise.reject(new Error('搜索失败'))
    const searchRequest = signRequest({
      comm: {
        _channelid: '0',
        _os_version: '6.2.9200-2',
        ct: '19',
        cv: '2151',
        guid: '1F70E520B2EAA7D25E11760783C53CA9',
        patch: '118',
        psrf_access_token_expiresAt: 0,
        psrf_qqaccess_token: '',
        psrf_qqopenid: '',
        psrf_qqunionid: '',
        tmeAppID: 'qqmusic',
        tmeLoginType: 0,
        uin: '0',
        wid: '7223299733393904640',
      },
      'music.search.SearchCgiService': {
        module: 'music.search.SearchCgiService',
        method: 'DoSearchForQQMusicDesktop',
        param: {
          grp: 1,
          num_per_page: limit,
          page_num: page,
          query: str,
          remoteplace: 'txt.newclient.top',
          search_type: searchType,
          searchid: this.getSearchId(),
        },
      },
    }, 4000)
    return searchRequest.then(({ body }) => {
      // console.log(body)
      const req = body?.['music.search.SearchCgiService'] ?? body?.req
      if (!req || body.code != this.successCode || req.code != this.successCode) {
        if (searchType) throw new Error('QQ Music catalog search failed')
        return this.musicSearch(str, page, limit, searchType, ++retryNum)
      }
      return req.data
    })
  },
  /**
   * PC 客户端版 searchid：32 位大写十六进制 GUID + 5 位补零随机数 = 37 字符。
   * 对应 QQ 音乐 PC 端 searchid 形状（服务端只需要唯一的会话 ID，形状一致即可）。
   */
  getSearchId() {
    let guid = ''
    for (let i = 0; i < 32; i++) guid += Math.floor(Math.random() * 16).toString(16)
    return guid.toUpperCase() + String(Math.floor(Math.random() * 100000)).padStart(5, '0')
  },
  async searchCatalog(query, type, page, limit) {
    const artist = type == 'artist'
    const { body, meta } = await this.musicSearch(query, page, limit, artist ? 1 : 2)
    const rows = artist ? body.singer?.list : body.album?.list
    if (!Number.isInteger(meta.sum) || (meta.sum > (page - 1) * limit && !Array.isArray(rows))) throw new Error('Invalid QQ Music catalog')
    const list = (rows ?? []).filter(item => artist ? item.singerMID && item.singerName : item.albumMID && item.albumName).map((item, index) => ({
      id: artist ? item.singerMID : item.albumMID,
      topAlbum: !artist && page == 1 && index == 0 && item.song_count > 1,
      name: artist ? item.singerName : item.albumName,
      author: artist ? '' : item.singerName ?? '',
      img: (artist ? item.singerPic : item.albumPic)?.replace(/^http:/, 'https:'),
      type,
      source: 'tx',
    }))
    return { list, more: page * limit < meta.sum }
  },
  async albumTracks(albumMid) {
    const { body } = await signRequest({
      comm: { ct: 19, cv: 1859, uin: '0' },
      req: {
        module: 'music.musichallAlbum.AlbumSongList',
        method: 'GetAlbumSongList',
        param: { albumMid, begin: 0, num: 100, order: 2 },
      },
    }, 4500)
    const songs = body?.req?.data?.songList
    if (body?.req?.code !== 0 || !Array.isArray(songs)) throw new Error('QQ Music album unavailable')
    return this.handleResult(songs.map(item => item.songInfo).filter(Boolean))
  },
  handleResult(rawList) {
    // console.log(rawList)
    if (!rawList || !Array.isArray(rawList)) return []
    const list = []
    rawList.forEach(item => {
      if (!item.file?.media_mid) return

      const { types, _types } = getFileQualities(item.file)
      let albumId = ''
      let albumName = ''
      if (item.album) {
        albumName = item.album.name
        albumId = item.album.mid
      }
      list.push({
        singer: formatSingerName(item.singer, 'name'),
        // name: item.name + (item.title_extra ?? ''),
        name: item.title,
        albumName,
        albumId,
        source: 'tx',
        interval: item.interval ? formatPlayTime(item.interval) : null,
        songId: item.id,
        albumMid: item.album?.mid ?? '',
        strMediaMid: item.file.media_mid,
        composer: item.composer,
        genre: item.genre,
        songmid: item.mid,
        img: (albumId === '' || albumId === '空')
          ? item.singer?.length ? `https://y.gtimg.cn/music/photo_new/T001R500x500M000${item.singer[0].mid}.jpg` : ''
          : `https://y.gtimg.cn/music/photo_new/T002R500x500M000${albumId}.jpg`,
        types,
        _types,
        typeUrl: {},
      })
    })
    // console.log(list)
    return list
  },
  search(str, page = 1, limit) {
    if (limit == null) limit = this.limit
    // http://newlyric.kuwo.cn/newlyric.lrc?62355680
    return this.musicSearch(str, page, limit).then(({ body, meta }) => {
      let list = this.handleResult(body.song.list)

      this.total = meta.sum
      this.page = page
      this.allPage = Math.ceil(this.total / limit)

      return Promise.resolve({
        list,
        allPage: this.allPage,
        limit,
        total: this.total,
        source: 'tx',
      })
    })
  },
}
