// Limit only the rendered copy. The player and stored metadata keep the full cover.
export const coverUrl = (url: string | null | undefined, size: 220 | 480 | 960) => {
  if (!url) return url
  if (/^https?:\/\/p\d+\.music\.126\.net\/[^?#]+$/.test(url)) {
    return `${url.replace(/^http:/, 'https:')}?param=${size}y${size}`
  }
  if (size == 220) {
    return url.replace('https://imge.kugou.com/stdmusic/480/', 'https://imge.kugou.com/stdmusic/240/')
      .replace('https://img1.kuwo.cn/star/albumcover/500/', 'https://img1.kuwo.cn/star/albumcover/300/')
  }
  return url
}
