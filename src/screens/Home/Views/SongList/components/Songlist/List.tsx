import { forwardRef, useImperativeHandle, useMemo, useState } from 'react'
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { useDockInset } from '@/components/BottomDock'
import { Skeleton } from '@/components/common/Skeleton'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { type ListInfoItem } from '@/store/songlist/state'
import { useTheme } from '@/store/theme/hook'
import { useLayout } from '@/utils/hooks'
import { useResponsive } from '@/utils/responsive'
import ListItem from './ListItem'

const GAP = 14

export interface ListProps {
  top?: number
  spotlight?: boolean
  onRefresh: () => void
  onLoadMore: () => void
  onOpenDetail: (item: ListInfoItem) => void
}

export type Status = 'loading' | 'refreshing' | 'end' | 'error' | 'idle'

export interface ListType {
  setList: (list: ListInfoItem[], showSource?: boolean) => void
  setStatus: (val: Status) => void
}

export default forwardRef<ListType, ListProps>(({ top = 0, spotlight, onRefresh, onLoadMore, onOpenDetail }, ref) => {
  const bottom = useDockInset()
  const { onLayout, width } = useLayout()
  const { contentMaxWidth, gutter, gridColumns, isTablet } = useResponsive()
  const theme = useTheme()
  const t = useI18n()
  const [list, setList] = useState<ListInfoItem[]>([])
  const [status, setStatus] = useState<Status>('loading')
  useImperativeHandle(ref, () => ({ setList, setStatus }), [])

  const contentWidth = width - gutter * 2
  const columns = gridColumns(isTablet ? 160 : 144, isTablet ? 5 : 3, contentWidth)
  const cardWidth = (contentWidth - GAP * (columns - 1)) / columns
  const featured = spotlight && list[0]
  const grid = useMemo(() => spotlight ? list.slice(1) : list, [list, spotlight])

  const footer = () => {
    if (status == 'loading' || (status == 'refreshing' && !list.length)) {
      return (
        <View style={styles.skeleton}>
          {spotlight && !list.length && <Skeleton style={[styles.hero, isTablet && styles.wideHero]} />}
          {Array.from({ length: list.length ? 1 : 2 }, (_, row) => (
            <View key={row} style={styles.row}>
              {Array.from({ length: columns }, (_, column) => (
                <View key={column} style={styles.cell}>
                  <Skeleton style={styles.cover} />
                  <Skeleton style={styles.title} />
                  <Skeleton style={styles.subtitle} />
                </View>
              ))}
            </View>
          ))}
        </View>
      )
    }
    if (status == 'error') {
      return <Text accessibilityRole="button" onPress={onLoadMore} style={styles.footer} color={theme['c-primary']}>{t('list_error')}</Text>
    }
    return status == 'end' ? <Text style={styles.footer} color={theme['c-font-label']}>{t('list_end')}</Text> : null
  }

  return (
    <View style={[styles.container, { maxWidth: contentMaxWidth }]} onLayout={onLayout}>
      {width > 0 && (
        <FlatList
          key={columns}
          contentContainerStyle={{ paddingTop: top + 4, paddingBottom: bottom, paddingHorizontal: gutter }}
          columnWrapperStyle={styles.row}
          numColumns={columns}
          data={grid}
          maxToRenderPerBatch={4}
          windowSize={8}
          keyExtractor={item => `${item.source}_${item.id}`}
          ListHeaderComponent={featured ? <ListItem key={`${featured.source}_${featured.id}`} item={featured} width={contentWidth} spotlight onPress={onOpenDetail} /> : null}
          renderItem={({ item }) => <ListItem item={item} width={cardWidth} onPress={onOpenDetail} />}
          onEndReachedThreshold={0.6}
          onEndReached={() => { if (status == 'idle' && list.length) onLoadMore() }}
          refreshControl={<RefreshControl progressViewOffset={top} colors={[theme['c-primary']]} refreshing={status == 'refreshing'} onRefresh={onRefresh} />}
          ListFooterComponent={footer()}
        />
      )}
    </View>
  )
})

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', alignSelf: 'center', overflow: 'hidden' },
  row: { flexDirection: 'row', gap: GAP },
  footer: { textAlign: 'center', paddingVertical: 16 },
  skeleton: { gap: 20 },
  hero: { height: 182, borderRadius: 22 },
  wideHero: { height: 272 },
  cell: { flex: 1, gap: 8 },
  cover: { aspectRatio: 1, borderRadius: 16 },
  title: { height: 16, width: '88%' },
  subtitle: { height: 12, width: '55%' },
})
