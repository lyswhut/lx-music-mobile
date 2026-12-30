import { httpFetch } from '../../request'
import { sizeFormate, formatPlayTime } from '../../index'

export default {
  limit: 30,
  getSinger(singers) {
    let arr = []
    singers.forEach(singer => {
      arr.push(singer.name)
    })
    return arr.join('、')
  },
  handleResult(rawList) {
    // console.log(rawList)
    if (!rawList) return []
    return rawList.map(item => {
      const types = []
      const _types = {}
      let size

      if (item.privilege.maxBrLevel == 'hires') {
        size = item.hr ? sizeFormate(item.hr.size) : null
        types.push({ type: 'flac24bit', size })
        _types.flac24bit = {
          size,
        }
      }
      switch (item.privilege.maxbr) {
        case 999000:
          size = item.sq ? sizeFormate(item.sq.size) : null
          types.push({ type: 'flac', size })
          _types.flac = {
            size,
          }
        case 320000:
          size = item.h ? sizeFormate(item.h.size) : null
          types.push({ type: '320k', size })
          _types['320k'] = {
            size,
          }
        case 192000:
        case 128000:
          size = item.l ? sizeFormate(item.l.size) : null
          types.push({ type: '128k', size })
          _types['128k'] = {
            size,
          }
      }

      types.reverse()

      return {
        singer: this.getSinger(item.ar),
        name: item.name,
        albumName: item.al.name,
        albumId: item.al.id,
        source: 'wy',
        interval: formatPlayTime(item.dt / 1000),
        composer: item.composer,
        genre: item.genre,
        songmid: item.id,
        img: item.al.picUrl,
        lrc: null,
        types,
        _types,
        typeUrl: {},
      }
    })
  },
  async cloudSearch(query, type, page, limit) {
    const offset = (page - 1) * limit
    const url = `https://music.163.com/api/cloudsearch/pc?type=${type}&offset=${offset}&limit=${limit}&s=${encodeURIComponent(query)}`
    const { body } = await httpFetch(url, { timeout: 3000 }).promise
    if (body?.code !== 200 || !body.result) throw new Error('NetEase search failed')
    return body.result
  },
  async searchCatalog(query, type, page, limit) {
    const artist = type == 'artist'
    const result = await this.cloudSearch(query, artist ? 100 : 10, page, limit)
    const total = artist ? result.artistCount : result.albumCount
    const rows = artist ? result.artists : result.albums
    if (!Number.isInteger(total) || (total > (page - 1) * limit && !Array.isArray(rows))) throw new Error('Invalid NetEase catalog')
    const list = (rows ?? []).filter(item => item.id && item.name).map((item, index) => ({
      id: String(item.id),
      topAlbum: !artist && page == 1 && index == 0 && item.size > 1,
      name: item.name,
      author: artist ? '' : item.artist?.name ?? '',
      img: artist ? item.img1v1Url || item.picUrl : item.picUrl,
      type,
      source: 'wy',
    }))
    return { list, more: page * limit < total }
  },
  async catalogTracks(type, id) {
    const { body } = await httpFetch(`https://music.163.com/api/v1/${type}/${id}`, { timeout: 4000 }).promise
    const songs = type == 'artist' ? body?.hotSongs : body?.songs
    if (body?.code !== 200 || !Array.isArray(songs)) throw new Error('NetEase tracks unavailable')
    return this.handleResult(songs.filter(item => item.privilege && item.ar && item.al))
  },
  async search(query, page = 1, limit = this.limit) {
    const offset = (page - 1) * limit
    const result = await this.cloudSearch(query, 1, page, limit)
    if (!Number.isInteger(result.songCount)) throw new Error('Invalid NetEase song count')
    const total = result.songCount
    if (total > offset && !Array.isArray(result.songs)) throw new Error('NetEase search results missing')
    const list = total <= offset ? [] : this.handleResult(result.songs.filter(item => item.privilege && item.ar && item.al))
    return { list, allPage: Math.ceil(total / limit), limit, total, source: 'wy' }
  },
}
