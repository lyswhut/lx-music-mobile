import { useCallback, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { ActivityIndicator, FlatList, RefreshControl, StyleSheet, View } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { filterList, type Comment, type CommentInfo } from '../utils'
import CommentFloor from './CommentFloor'

export interface CommentPageProps {
  musicInfo: LX.Music.MusicInfoOnline
  onUpdateTotal: (total: number) => void
  refreshRef: Ref<() => void>
}

interface ListProps extends CommentPageProps {
  getComments: (musicInfo: LX.Music.MusicInfoOnline, page: number, limit: number) => Promise<CommentInfo>
}

type Status = 'loading' | 'refreshing' | 'end' | 'error' | 'idle'

const PAGE_SIZE = 15

export default ({ musicInfo, onUpdateTotal, refreshRef, getComments }: ListProps) => {
  const { theme, accent } = useGlassColors()
  const flatListRef = useRef<FlatList<Comment>>(null)
  const nextPage = useRef(1)
  const loading = useRef(false)
  const [list, setList] = useState<Comment[]>([])
  const [status, setStatus] = useState<Status>('loading')

  const load = useCallback((page: number, refreshing = false) => {
    if (loading.current) return
    loading.current = true
    nextPage.current = page
    setStatus(refreshing ? 'refreshing' : 'loading')
    void getComments(musicInfo, page, PAGE_SIZE).then(({ comments, maxPage, total }) => {
      if (page == 1) onUpdateTotal(total)
      setList(current => filterList(page == 1 ? comments : [...current, ...comments]))
      nextPage.current = page + 1
      setStatus(page >= maxPage ? 'end' : 'idle')
    }, () => {
      setStatus('error')
    }).finally(() => { loading.current = false })
  }, [getComments, musicInfo, onUpdateTotal])

  useEffect(() => { load(1) }, [load])

  const refresh = () => { load(1, true) }
  useImperativeHandle(refreshRef, () => () => {
    flatListRef.current?.scrollToOffset({ offset: 0, animated: true })
    refresh()
  })

  return (
    <FlatList
      ref={flatListRef}
      style={styles.list}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      data={list}
      onEndReachedThreshold={0.5}
      removeClippedSubviews={false}
      renderItem={({ item }) => <CommentFloor comment={item} />}
      keyExtractor={item => String(item.id)}
      onEndReached={() => { if (status == 'idle') load(nextPage.current) }}
      refreshControl={(
        <RefreshControl
          colors={[accent]}
          tintColor={accent}
          progressBackgroundColor={theme['c-content-background']}
          refreshing={status == 'refreshing'}
          onRefresh={refresh}
        />
      )}
      ListFooterComponent={<Footer status={status} onRetry={() => { load(nextPage.current) }} />}
    />
  )
}

const Footer = ({ status, onRetry }: { status: Status, onRetry: () => void }) => {
  const { theme, divider, accent, surface } = useGlassColors()
  const t = useI18n()
  if (status == 'idle' || status == 'refreshing') return null
  if (status == 'error') {
    return (
      <SpringPressable accessibilityRole="button" onPress={onRetry} contentStyle={[styles.retry, { backgroundColor: surface }]}>
        <Text size={14} color={accent}>{t('list_error')}</Text>
      </SpringPressable>
    )
  }
  return (
    <View style={[styles.footer, status == 'end' && { borderTopColor: divider, borderTopWidth: StyleSheet.hairlineWidth }]}>
      {status == 'loading' && <ActivityIndicator size="small" color={accent} />}
      <Text size={13} color={theme['c-650']}>{t(status == 'loading' ? 'list_loading' : 'list_end')}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: {
    paddingHorizontal: 16,
    paddingTop: 6,
    paddingBottom: 24,
    gap: 12,
  },
  footer: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 8, paddingVertical: 16 },
  retry: { alignItems: 'center', justifyContent: 'center', borderRadius: 22, minHeight: 44 },
})
