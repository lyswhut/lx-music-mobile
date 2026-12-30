import { type ComponentProps, useCallback, useEffect, useRef, useState } from 'react'
import { FlatList, Image as RNImage, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useDockInset } from '@/components/BottomDock'
import AppIcon from '@/components/common/AppIcon'
import BrandArtworkPlaceholder from '@/components/common/BrandArtworkPlaceholder'
import Image from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { catalogSources, searchCatalog, type CatalogType, type Entry } from '@/core/search/catalog'
import { useI18n } from '@/lang'
import { type Source } from '@/store/search/music/state'
import { interleave } from '@/store/search/state'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { coverUrl } from '@/utils/cover'
import { useLayout } from '@/utils/hooks'
import { useResponsive } from '@/utils/responsive'
import GenreArt, { genres } from '../GenreArt'
import type BlankView from './BlankView'
import HistorySearch, { type HistorySearchType } from './BlankView/HistorySearch'
import HotSearch from './BlankView/HotSearch'

type Status = 'loading' | 'idle' | 'error' | 'end'

export const WideCatalog = ({ top, source, editing, onSearch, onCategory }: ComponentProps<typeof BlankView>) => {
  const t = useI18n()
  const { gutter, gridColumns } = useResponsive()
  const { width, onLayout } = useLayout()
  const columns = Math.max(3, gridColumns(170, 4, width))
  const inset = useDockInset()
  const history = useRef<HistorySearchType>(null)
  const scroll = useRef<ScrollView>(null)
  const showHistory = useSettingValue('search.isShowHistorySearch')
  const showHot = useSettingValue('search.isShowHotSearch')
  useEffect(() => { history.current?.show() }, [showHistory])
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }) }, [editing])

  const categories = (
    <View onLayout={onLayout}>
      <Text accessibilityRole="header" size={21} style={styles.browseTitle}>{t('search_browse')}</Text>
      <View style={styles.grid}>
        {genres.map((genre, index) => {
          const name = t(`search_genre_${genre}`)
          return (
            <SpringPressable key={genre} accessibilityRole="button" accessibilityLabel={name} onPress={() => { onCategory(name) }}
              style={[styles.tileWrap, { width: columns == 4 ? '25%' : '33.3333%' }]} contentStyle={styles.tile} scaleTo={0.96}>
              <GenreArt index={index} />
              <RNImage source={cardFadeImage} resizeMode="stretch" style={styles.shade} />
              <Text numberOfLines={1} size={18} color="#fff" style={styles.tileLabel}>{name}</Text>
            </SpringPressable>
          )
        })}
      </View>
    </View>
  )
  return (
    <ScrollView ref={scroll} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: gutter, paddingTop: top + 10, paddingBottom: inset + 20 }}>
      {!editing && categories}
      {showHistory && <HistorySearch ref={history} onSearch={onSearch} />}
      {showHot && <HotSearch source={source} onSearch={onSearch} />}
      {editing && categories}
    </ScrollView>
  )
}

export const useCatalog = (query: string, source: Source, type: CatalogType, started: boolean) => {
  const [items, setItems] = useState<Entry[]>([])
  const [status, setStatus] = useState<Status>('loading')
  const providers = useRef(catalogSources(source))
  const next = useRef(1)
  const pending = useRef(false)
  const load = useCallback(async() => {
    if (pending.current || !providers.current.length) return
    pending.current = true
    setStatus('loading')
    const page = next.current
    const results = await Promise.allSettled(providers.current.map(async id => ({
      id,
      ...await searchCatalog(id, query, type, page),
    })))
    pending.current = false
    const pages = results.flatMap(result => result.status == 'fulfilled' ? [result.value] : [])
    if (!pages.length) {
      setStatus('error')
      return
    }
    const entries = interleave(pages.map(result => result.list))
    setItems(current => page == 1 ? entries : [...current, ...entries])
    providers.current = pages.filter(result => result.more).map(result => result.id)
    next.current++
    setStatus(providers.current.length ? 'idle' : 'end')
  }, [query, type])

  useEffect(() => { if (started) void load() }, [load, started])
  return { items, status, load }
}

interface RowProps {
  item: Entry
  onOpen: (item: Entry) => void
}

export const CatalogArt = ({ item, size = 50 }: { item: Entry, size?: number }) => {
  const theme = useTheme()
  const artist = item.type == 'artist'
  const large = size > 50
  const style = { width: size, height: size, borderRadius: artist ? size / 2 : large ? 13 : 8 }
  return item.img
    ? <Image url={coverUrl(item.img, large ? 480 : 220)} style={style} />
    : <View style={[style, styles.placeholder, { backgroundColor: theme['c-100'] }]}>
        <AppIcon name={artist ? 'artist' : 'album'} size={size * 0.6} color={theme['c-500']} />
      </View>
}

export const CatalogRow = ({ item, onOpen }: RowProps) => {
  const theme = useTheme()
  const t = useI18n()
  const caption = [t(`search_type_${item.type}`), item.author].filter(Boolean).join(' · ')
  return (
    <TouchableOpacity style={[styles.row, { borderBottomColor: theme['c-150'] }]} accessibilityRole="button"
      accessibilityLabel={`${item.name}，${caption}`} onPress={() => { onOpen(item) }}>
      <CatalogArt item={item} />
      <View style={styles.info}>
        <Text size={17} numberOfLines={1} style={styles.name}>{item.name}</Text>
        <Text size={14} numberOfLines={1} color={theme['c-650']}>{caption}</Text>
      </View>
      <AppIcon name="chevron-right" size={20} color={theme['c-500']} />
    </TouchableOpacity>
  )
}

export const CatalogList = ({ items, status, top, onMore, onOpen }: {
  items: Entry[]
  status: Status
  top: number
  onMore?: () => void
  onOpen: RowProps['onOpen']
}) => {
  const inset = useDockInset()
  const { gutter } = useResponsive()
  const t = useI18n()
  const theme = useTheme()
  const footer = status == 'loading' ? t('list_loading') : status == 'error' ? t('list_error') : ''
  return (
    <FlatList data={items} contentContainerStyle={{ paddingTop: top, paddingBottom: inset, paddingHorizontal: gutter }}
      renderItem={({ item }) => <CatalogRow item={item} onOpen={onOpen} />}
      keyExtractor={item => `${item.source}-${item.type}-${item.id ?? item.name}`}
      onEndReachedThreshold={0.45} onEndReached={status == 'idle' ? onMore : undefined}
      ListEmptyComponent={status == 'end' ? (
        <View>
          <BrandArtworkPlaceholder variant="search" size={96} style={styles.emptyArt} />
          <Text color={theme['c-font-label']} style={styles.footer}>{t('search_empty')}</Text>
        </View>
      ) : null}
      ListFooterComponent={footer ? (
        <Text onPress={status == 'error' ? onMore : undefined} color={theme['c-font-label']} style={styles.footer}>{footer}</Text>
      ) : null} />
  )
}

const styles = StyleSheet.create({
  browseTitle: { fontWeight: '800', marginTop: 8, marginBottom: 14, letterSpacing: -0.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -8, rowGap: 16 },
  tileWrap: { paddingHorizontal: 8 },
  tile: { aspectRatio: 1.66, borderRadius: 16, overflow: 'hidden', justifyContent: 'flex-end', backgroundColor: '#565563' },
  shade: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 0.58 },
  tileLabel: { marginHorizontal: 16, marginBottom: 14, fontWeight: '800', letterSpacing: -0.25 },
  row: { minHeight: 68, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: StyleSheet.hairlineWidth },
  info: { flex: 1, gap: 2 },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  name: { fontWeight: '600' },
  emptyArt: { alignSelf: 'center', marginTop: 32, borderRadius: 48 },
  footer: { textAlign: 'center', paddingVertical: 20 },
})
