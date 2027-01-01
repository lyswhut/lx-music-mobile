// Run with Node 24: node --test tests/search.test.cjs
const { test } = require('node:test')
const assert = require('node:assert/strict')
const { searchLists } = require('../src/screens/Home/Views/Mylist/MusicList/search.ts')
const { similar } = require('../src/utils/common.ts')
const song = (id, name = id, singer = 'Singer', albumName = 'Album') => ({ id, name, singer, meta: { albumName } })
const songs = n => Array.from({ length: n }, (_, i) => song(String(i)))

test('10,000 tracks, exact and fuzzy ranking, duplicates by list, literal characters and no source edits', async() => {
  const tracks = songs(10000)
  tracks[9999] = song('id', 'AbC[xyz]')
  tracks[3] = song('s', 'other', 'ABC')
  tracks[6] = song('a', 'other', 'other', 'abc')
  tracks[7] = song('f', 'a-b-c')
  const before = JSON.stringify(tracks)
  const search = q => searchLists(q, [{ id: 'x', name: 'A' }, { id: 'y', name: 'B' }], async id => id === 'x' ? tracks : [tracks[9999]], () => false, similar)
  const { rows } = await search(' AbC ')
  assert.deepEqual(rows.map(r => [r.listId, r.index]), [['x', 9999], ['y', 0], ['x', 3], ['x', 6], ['x', 7]])
  assert.equal((await search('[xyz]')).rows.length, 2)
  assert.deepEqual((await search('  ')).rows, [])
  assert.equal(JSON.stringify(tracks), before)
})

test('one unreadable list does not hide matches in the other lists', async() => {
  const lists = [{ id: 'x', name: 'A' }, { id: 'y', name: 'B' }]
  const result = await searchLists('abc', lists, async id => {
    if (id === 'x') throw new Error('unavailable')
    return [song('abc')]
  }, () => false, similar)
  assert.equal(result.failed, true)
  assert.deepEqual(result.rows.map(row => row.listId), ['y'])
})

test('an obsolete search stops without loading more lists', async() => {
  const loaded = []
  const lists = [{ id: 'x', name: 'A' }, { id: 'y', name: 'B' }]
  const result = await searchLists('abc', lists, async id => {
    loaded.push(id)
    return songs(1000)
  }, () => loaded.length > 0, similar)
  assert.equal(result, undefined)
  assert.deepEqual(loaded, ['x'])
})
