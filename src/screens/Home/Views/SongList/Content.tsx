import { useEffect, useState } from 'react'
import { View } from 'react-native'
import { Skeleton } from '@/components/common/Skeleton'
import { CURATED_MOODS, type PlaylistFilters } from '@/core/unifiedSonglist'
import { getSongListSetting, saveSongListSetting } from '@/utils/data'
import { log } from '@/utils/log'
import HeaderBar from './HeaderBar'
import List from './List'
import { findTag } from './TagList/List'

export default () => {
  const [filters, setFilters] = useState<PlaylistFilters>()
  useEffect(() => {
    void getSongListSetting().then(({ sortId, tagId, tagName }) => {
      const mood = CURATED_MOODS.find(mood => mood.id == tagId)
      setFilters({
        moodId: mood?.id ?? 'featured',
        sort: sortId == 'newest' ? 'newest' : 'popular',
        customTag: findTag(tagName)?.[0],
      })
    }, error => {
      log.error('Failed to load playlist preferences', error)
      setFilters({ moodId: 'featured', sort: 'popular' })
    })
  }, [])

  if (!filters) return <Skeleton style={{ margin: 20, height: 180, borderRadius: 22 }} />
  return (
    <View style={{ flex: 1 }}>
      <HeaderBar value={filters} onChange={next => {
        setFilters(next)
        void saveSongListSetting({ tagId: next.moodId, sortId: next.sort, tagName: next.customTag ?? '' })
      }} />
      <List key={(filters.customTag ?? filters.moodId) + filters.sort} {...filters} />
    </View>
  )
}
