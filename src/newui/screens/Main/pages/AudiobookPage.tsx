import { useCallback, useState } from 'react'
import { Pressable, StyleSheet } from 'react-native'

// 直连 entry 而非 '@/newui/navigation' 桶口：避免 navigation/index → register → screens → 本文件的循环引用
import { pushNewUiAudiobookDetail } from '@/newui/navigation/entry'

import type { TyAlbumListItem, TySection } from '@/core/audiobook'

import {
  CardGrid,
  ChipRow,
  EmptyTip,
  PagingEnd,
  PagingStatus,
  PlCard,
} from '@/newui/components'
import {
  NEW_UI_AUDIOBOOK_EMPTY,
  NEW_UI_AUDIOBOOK_SECTIONS,
  NEW_UI_AUDIOBOOK_STATUS,
  NEW_UI_PAGING_END_TEXT,
  audiobookCardMeta,
} from '@/newui/const'
import { useAudiobookAlbums, useGridItemWidth, usePageEndReached } from '@/newui/hooks'
import { RANK_CARD } from '@/newui/theme'

import type { NewUiPageProps } from '../../types'

/**
 * 听书页容器：分区 chip 行（最新 / 热门 / 新书 / 榜单 / 推荐）+ 专辑卡网格（竖屏 3 列）+ 触底续取。
 * 数据来自 core/audiobook 的 tingyoufm rank 接口（每页 30 条，has_more 判尾）；
 * 分页总线与排行榜同款（usePageEndReached，滚动容器在主屏 PageViewport），切分区即重打第 1 页。
 * 点卡进专辑详情层，本页不直接播章节。
 */
export const AudiobookPage = ({ componentId }: NewUiPageProps) => {
  const [section, setSection] = useState<TySection>('latest')
  const albums = useAudiobookAlbums(section)
  const cardWidth = useGridItemWidth()

  const handleSectionSelect = useCallback((key: string) => {
    setSection(key as TySection)
  }, [])

  const handlePress = useCallback((album: TyAlbumListItem) => {
    // passProps 只带 hero 先行展示的可序列化字段，详情与章节由详情层入场后自取
    pushNewUiAudiobookDetail(componentId, {
      id: album.id,
      title: album.title,
      cover_url: album.cover_url,
    })
  }, [componentId])

  // 触底续取：距底判定在主屏 PageViewport，这里只接信号；在途由 hook 内部拦住
  usePageEndReached(albums.loadNextBatch)

  const showGrid = !albums.loading && albums.items.length > 0
  // 状态行只在「还有下一页或上一批失败」且在途 / 失败时露出，与排行榜同口径
  const showStatus = (albums.hasMore || albums.batchFailed) && (albums.batchLoading || albums.batchFailed)
  // 站点报完（has_more=false）且无在途 / 失败时，网格尾收上「没有更多了」
  const showEnd = !albums.hasMore && !albums.loading && !albums.batchLoading && !albums.batchFailed &&
    albums.items.length > 0

  return (
    <>
      {/* 分区条走首页同款 `cat` 形态：整行铺满容器、胶囊按文案自适应宽度，
          与顶部工具栏的间距节奏对齐首页（缺省 tabs 形态上边距为负，会贴到顶栏底下） */}
      <ChipRow
        variant="cat"
        items={NEW_UI_AUDIOBOOK_SECTIONS.map(({ key, label }) => ({ key, label }))}
        activeKey={section}
        onSelect={handleSectionSelect}
      />
      {showGrid ? (
        <CardGrid style={styles.grid}>
          {albums.items.map(album => (
            <PlCard
              key={album.id}
              width={cardWidth}
              title={album.title}
              // 封面种子用专辑坐标：无图 / 图挂了时同一张书始终落同一底纹
              artSeed={`tingyou:${album.id}`}
              artUri={album.cover_url || undefined}
              meta={audiobookCardMeta(album)}
              onPress={() => handlePress(album)}
            />
          ))}
          {showStatus ? (
            <PagingStatus
              disabled={albums.batchLoading}
              loading={albums.batchLoading}
              text={albums.batchFailed ? NEW_UI_AUDIOBOOK_STATUS.retry : NEW_UI_AUDIOBOOK_STATUS.loading}
              onPress={albums.loadMore}
            />
          ) : null}
          {showEnd ? <PagingEnd inGrid text={NEW_UI_PAGING_END_TEXT} /> : null}
        </CardGrid>
      ) : (
        // 首批失败给点按重试（与歌单详情首屏失败同口径）；加载 / 真空态裸提示
        albums.error != null ? (
          <Pressable onPress={albums.reload}>
            <EmptyTip text={albums.error} />
          </Pressable>
        ) : (
          <EmptyTip text={albums.loading ? NEW_UI_AUDIOBOOK_EMPTY.loading : NEW_UI_AUDIOBOOK_EMPTY.empty} />
        )
      )}
    </>
  )
}

const styles = StyleSheet.create({
  /** 网格上间距，与排行榜同款 */
  grid: {
    marginTop: RANK_CARD.gridMarginTop,
  },
})

AudiobookPage.displayName = 'NewUIAudiobookPage'
