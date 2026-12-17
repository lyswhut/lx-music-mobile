// Use explicit catalog labels, not language guesses from an artist's name.
const genres = /说唱|嘻哈|Hip[- ]?Hop|古典|电音|电子|摇滚|民谣|国风|古风|乡村|爵士|流行|R&B|蓝调|雷鬼|金属|朋克|独立音乐/i
const categories = /ACG|动漫|游戏|影视|日语|韩语|粤语|国语|华语|欧美|纯音乐|轻音乐|原声/i

const english = new Map([
  ['folk', '民谣'], ['rock', '摇滚'], ['classical', '古典'], ['jazz', '爵士'], ['electronic', '电音'], ['edm', '电音'],
  ['rap', '说唱'], ['country', '乡村'], ['pop', '流行'], ['blues', '蓝调'], ['metal', '金属'], ['punk', '朋克'], ['reggae', '雷鬼'],
])
export const categoryName = (label: string) => categories.exec(label)?.[0] ?? ''

export const genreName = (label: string) => {
  const translated = english.get(label.trim().toLowerCase())
  if (translated) return translated
  const genre = genres.exec(label)?.[0]
  if (!genre) return ''
  if (/嘻哈|hip/i.test(genre)) return '说唱'
  return genre == '电子' ? '电音' : genre
}

export const tagCollection = (tracks: LX.Music.MusicInfoOnline[], label: string) => {
  const genre = genreName(label)
  const category = categoryName(label)
  for (const { meta } of tracks) {
    if (genre) meta.genre ??= genre
    if (category) meta.category ??= category
  }
  return tracks
}

export const trackCategory = (song: LX.Music.MusicInfo) => {
  const label = song.name + ' ' + song.meta.albumName
  if (/\blive\b|现场版|演唱会/i.test(label)) return '现场'
  if (/\binstrumental\b|纯音乐|伴奏/i.test(label)) return '纯音乐'
  if (/\bremix\b|混音版/i.test(label)) return '混音'
  if (/\bacoustic\b|不插电/i.test(label)) return '原声'
  if (/\bost\b|影视|原声带|主题曲|片尾曲|插曲/i.test(label)) return '影视'
  return song.meta.category ?? ''
}
