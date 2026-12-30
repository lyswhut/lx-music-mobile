import { sizeFormate } from '../../../common'

const fields = [
  ['128k', 'size_128mp3'],
  ['320k', 'size_320mp3'],
  ['flac', 'size_flac'],
  ['flac24bit', 'size_hires'],
]

export const getFileQualities = file => {
  const types = []
  const _types = {}
  for (const [type, field] of fields) {
    if (!(file[field] > 0)) continue
    const size = sizeFormate(file[field])
    types.push({ type, size })
    _types[type] = { size }
  }
  return { types, _types }
}
