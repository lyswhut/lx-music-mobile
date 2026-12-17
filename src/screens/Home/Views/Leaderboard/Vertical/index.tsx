import { useCallback, useEffect, useRef, useState } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import FilterTabs from '@/components/common/FilterTabs'
import GlassTabs from '@/components/common/GlassTabs'
import { ChartSkeleton } from '@/components/common/Skeleton'
import Text from '@/components/common/Text'
import { DEFAULT_SETTING } from '@/config/constant'
import { getBoardsList, NEW_RELEASES } from '@/core/leaderboard'
import { useI18n } from '@/lang'
import boardState, { type Source } from '@/store/leaderboard/state'
import { useTheme } from '@/store/theme/hook'
import { getLeaderboardSetting, saveLeaderboardSetting } from '@/utils/data'
import { useLayout } from '@/utils/hooks'
import { useResponsive } from '@/utils/responsive'
import MusicList, { type MusicListType } from '../MusicList'
import ChartSheet, { type Chart, getCategory } from './ChartSheet'
import Featured from './Featured'

const curated = [
  ['wy__3778678', 'charts_curated_hot'],
  [NEW_RELEASES, 'charts_curated_new'],
  ['tx__62', 'charts_curated_soar'],
  ['kw__158', 'charts_curated_viral'],
  ['wy__2809513713', 'charts_curated_western'],
  ['wy__745956260', 'charts_curated_jkpop', 'wy__5059644681'],
  ['wy__5059642708', 'charts_curated_guofeng'],
  ['tx__58', 'charts_curated_electronic', 'wy__1978921795'],
] as const

const loadBoards = async(source: Source) => {
  const boards = await getBoardsList(source)
  return boards.map(({ id, name: rawName }) => {
    const name = rawName.replace(/^(?:(?:网易云|QQ|酷狗|酷我|咪咕|腾讯)\s*(?:音乐(?!人))?|巅峰榜|黑胶VIP|LOOK|joox|喜力)[·\s-]*/i, '')
    return { source, id, name, category: getCategory(name) }
  })
}

const loadCatalog = async(t: ReturnType<typeof useI18n>) => {
  const [results, { boardId }] = await Promise.all([
    Promise.allSettled(boardState.sources.map(loadBoards)),
    getLeaderboardSetting(),
  ])
  const boards = results.flatMap(result => result.status == 'fulfilled' ? result.value : [])
  const groups: Array<{ name: string, charts: Chart[] }> = []
  const seen = new Set<string>()
  for (const [id, key, alternate] of curated) {
    const charts = boards.filter(board => board.id == id || board.id == alternate)
    if (!charts.length) continue
    for (const board of charts) seen.add(board.name)
    const name = t(key)
    if (charts.length == 1) charts[0] = { ...charts[0], name }
    groups.push({ name, charts })
  }
  const list = groups.flatMap(group => group.charts)
  for (const board of boards) {
    if (seen.has(board.name)) continue
    list.push(board)
    seen.add(board.name)
  }
  const initialId = boardId == DEFAULT_SETTING.leaderboard.boardId ? curated[0][0] : boardId
  return { groups, list, initialId }
}

export default ({ compact = false }: { compact?: boolean }) => {
  const theme = useTheme()
  const t = useI18n()
  const { contentMaxWidth, gutter, isTablet } = useResponsive()
  const showFeatured = !compact || isTablet
  const { onLayout, width } = useLayout()
  // Track rows and the chart skeleton already include 20dp on each side.
  const canvas = [styles.canvas, { maxWidth: contentMaxWidth, paddingHorizontal: gutter - 20 }]
  const music = useRef<MusicListType>(null)
  const [catalog, setCatalog] = useState<Awaited<ReturnType<typeof loadCatalog>> | null>()
  const [selectedId, setSelectedId] = useState<string>()
  const [retry, setRetry] = useState(0)
  const [listKey, setListKey] = useState(0)
  const [open, setOpen] = useState(false)
  const [covers, setCovers] = useState<Record<string, LX.Music.MusicInfoOnline>>({})
  const remember = useCallback((id: string, track: LX.Music.MusicInfoOnline) => {
    setCovers(prev => prev[id] == track ? prev : { ...prev, [id]: track })
  }, [])

  useEffect(() => {
    let mounted = true
    void loadCatalog(t).then(result => {
      if (mounted) setCatalog(result)
    }, () => {
      if (mounted) setCatalog(null)
    })
    return () => { mounted = false }
  }, [retry, t])

  useEffect(() => {
    // MusicList restores the cached page on mount, with the scroll position reset.
    const reset = () => { setListKey(key => key + 1) }
    const onTab = (tab: string) => { if (tab === 'nav_top') reset() }
    const showNew = () => {
      setOpen(false)
      setSelectedId(NEW_RELEASES)
      reset()
    }
    global.app_event.on('scrollToTopOrRefresh', onTab)
    if (!compact) global.app_event.on('showNewReleases', showNew)
    return () => {
      global.app_event.off('scrollToTopOrRefresh', onTab)
      if (!compact) global.app_event.off('showNewReleases', showNew)
    }
  }, [compact])

  const active = catalog?.list.find(board => board.id == (selectedId ?? catalog.initialId)) ?? catalog?.list[0]
  useEffect(() => {
    if (active) music.current?.loadList(active.source, active.id)
  }, [active, listKey])

  if (catalog === undefined) return <View style={canvas}><ChartSkeleton /></View>
  if (!catalog || !active) {
    return (
      <View style={styles.wait}>
        <Text color={theme['c-primary']} onPress={() => { setCatalog(undefined); setRetry(count => count + 1) }}>{t('charts_retry')}</Text>
      </View>
    )
  }

  const select = (board: Chart) => {
    setOpen(false)
    if (active.id == board.id) return
    setSelectedId(board.id)
    void saveLeaderboardSetting({ source: board.source, boardId: board.id })
  }
  const group = catalog.groups.find(item => item.charts.includes(active))
  const cards = catalog.groups.map(item => ({
    ...(item == group ? active : item.charts[0]),
    name: item.name,
  }))
  if (!group) cards.unshift(active)
  const header = (
    <View onLayout={onLayout}>
      <FilterTabs compact items={cards.map(({ id, name }) => ({ action: id, label: name }))} value={active.id}
        onChange={id => { select(cards.find(board => board.id == id)!) }} />
      {showFeatured && width > 0 && <Featured width={width} boards={cards} covers={covers} active={active.id} onSelect={select} />}
      <View style={[styles.section, !showFeatured && styles.short]}>
        {group && group.charts.length > 1
          ? <View style={styles.subcharts}>
              <GlassTabs compact items={group.charts.map(({ id, name }) => ({ id, label: name }))} value={active.id}
                onChange={id => { select(group.charts.find(board => board.id == id)!) }} />
            </View>
          : <Text size={21} style={styles.title} numberOfLines={1}>{active.name}</Text>}
        <TouchableOpacity accessibilityRole="button" style={[styles.more, { backgroundColor: theme.isDark ? '#ffffff1c' : '#76768012' }]}
          hitSlop={{ top: 6, bottom: 6 }} onPress={() => { setOpen(true) }}>
          <Text size={13} numberOfLines={1} style={styles.label}>{t('charts_more')}</Text>
          <AppIcon size={17} name="chevron-down" color={theme['c-750']} />
        </TouchableOpacity>
      </View>
    </View>
  )

  return <>
    <View style={canvas}>
      <MusicList key={listKey} ref={music} header={header} onTopTrack={showFeatured ? remember : undefined} />
    </View>
    {open && <ChartSheet boards={catalog.list} active={active.id} onSelect={select} onClose={() => { setOpen(false) }} />}
  </>
}

const styles = StyleSheet.create({
  canvas: { flex: 1, width: '100%', alignSelf: 'center' },
  section: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 55, marginTop: 7, marginHorizontal: 20 },
  title: { flex: 1, fontWeight: 'bold', letterSpacing: -0.4 },
  subcharts: { flex: 1, maxWidth: 240, marginRight: 'auto' },
  more: { flexDirection: 'row', gap: 3, alignItems: 'center', paddingLeft: 12, paddingRight: 7, borderRadius: 18, height: 32 },
  label: { fontWeight: '600', flexShrink: 1 },
  short: { marginTop: 0, minHeight: 46, maxWidth: 480 },
  wait: { paddingTop: 72, alignItems: 'center' },
})
