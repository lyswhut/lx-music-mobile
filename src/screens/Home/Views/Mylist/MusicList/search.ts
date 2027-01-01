export interface SearchResult {
  listId: string
  listName: string
  index: number
  song: LX.Music.MusicInfo
}

// Match literal substrings before ordered characters, without constructing a regex
// from user input. Yield between batches so typing can supersede an old search.
export const searchLists = async(
  text: string,
  lists: ReadonlyArray<{ id: string, name: string }>,
  load: (id: string) => Promise<LX.List.ListMusics>,
  cancelled: () => boolean,
  similarity: (query: string, value: string) => number,
) => {
  const groups: SearchResult[][] = [[], [], []]
  const fuzzy: Array<{ row: SearchResult, score: number }> = []
  const query = text.trim().toLowerCase()
  let failed = false
  let count = 0
  if (!query) return { rows: [], failed }
  for (const { id, name } of lists) {
    if (cancelled()) return
    let songs
    try {
      songs = await load(id)
    } catch {
      failed = true
      continue
    }
    for (let index = 0; index < songs.length; index++) {
      if (++count % 300 == 0) await new Promise<void>(resolve => setTimeout(resolve, 0))
      if (cancelled()) return
      const song = songs[index]
      const fields = [song.name, song.singer, song.meta.albumName].map(value => value?.toLowerCase() ?? '')
      const rank = fields.findIndex(value => value.includes(query))
      const row = { listId: id, listName: name, index, song }
      if (rank >= 0) groups[rank].push(row)
      else {
        const value = fields.join('')
        let pos = 0
        for (let i = 0; i < value.length && pos < query.length; i++) {
          if (value[i] == query[pos]) pos++
        }
        if (pos == query.length) fuzzy.push({ row, score: similarity(query, value) })
      }
    }
  }
  fuzzy.sort((a, b) => b.score - a.score)
  return { rows: groups[0].concat(groups[1], groups[2], fuzzy.map(item => item.row)), failed }
}
