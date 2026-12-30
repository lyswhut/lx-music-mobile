import { memo, useMemo, useEffect, useRef, useState, useCallback } from 'react'
import { StyleSheet, View } from 'react-native'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import AppIcon from '@/components/common/AppIcon'
import Header, { HeaderButton } from './components/Header'
import { HotCommentsContext } from './components/CommentFloor'
import { type CommentPageProps } from './components/List'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassTabs from '@/components/common/GlassTabs'
import SpringPressable from '@/components/common/SpringPressable'
import CommentHot from './CommentHot'
import CommentNew from './CommentNew'
import { haptic } from '@/utils/haptics'
import music from '@/utils/musicSdk'
import { useResponsive } from '@/utils/responsive'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { COMPONENT_IDS } from '@/config/constant'
import { setComponentId } from '@/core/common'
import PageContent from '@/components/PageContent'
import { usePlayMusicInfo } from '@/store/player/hook'

const TABS = ['hot', 'new'] as const
type ActiveId = typeof TABS[number]

const CommentPage = memo(({ id, active, musicInfo, onUpdateTotal, refreshRef }: CommentPageProps & {
  id: ActiveId
  active: boolean
}) => {
  const initedRef = useRef(false)
  if (active) initedRef.current = true
  if (!initedRef.current) return null
  const Page = id == 'hot' ? CommentHot : CommentNew
  return (
    <HotCommentsContext.Provider value={id == 'hot'}>
      <Page musicInfo={musicInfo} onUpdateTotal={onUpdateTotal} refreshRef={active ? refreshRef : null} />
    </HotCommentsContext.Provider>
  )
})

const getMusicInfo = (musicInfo: LX.Player.PlayMusic | null) => {
  if (!musicInfo) return null
  return 'progress' in musicInfo ? musicInfo.metadata.musicInfo : musicInfo
}

export default memo(({ componentId }: {
  componentId: string
}) => {
  const [activeId, setActiveId] = useState<ActiveId>('hot')
  const playing = getMusicInfo(usePlayMusicInfo().musicInfo)
  const [musicInfo, setMusicInfo] = useState(playing)

  useEffect(() => {
    setComponentId(COMPONENT_IDS.comment, componentId)
  }, [componentId])

  return (
    <PageContent>
      <CommentContent
        key={musicInfo?.id}
        musicInfo={musicInfo}
        onSync={playing && playing.id != musicInfo?.id ? () => { setMusicInfo(playing) } : undefined}
        activeId={activeId}
        setActiveId={setActiveId}
      />
    </PageContent>
  )
})

const CommentContent = ({ musicInfo, onSync, activeId, setActiveId }: {
  musicInfo: LX.Music.MusicInfo | null
  onSync?: () => void
  activeId: ActiveId
  setActiveId: (id: ActiveId) => void
}) => {
  const pagerViewRef = useRef<PagerView>(null)
  const refreshRef = useRef<() => void>(null)
  const [total, setTotal] = useState<Partial<Record<ActiveId, number>>>({})
  const t = useI18n()
  const { isTablet } = useResponsive()
  const { theme, accent, primaryText, divider, radii } = useGlassColors()
  const supported = !!musicInfo?.id && musicInfo.source != 'local' && !!music[musicInfo.source].comment

  const tabs = useMemo(() => TABS.map(id => {
    const count = total[id]
    return { id, label: t(`comment_tab_${id}`, { total: count == null ? '' : `(${count})` }).trim() }
  }), [total, t])

  const toggleTab = useCallback((id: ActiveId) => {
    if (id == activeId) return
    setActiveId(id)
    pagerViewRef.current?.setPage(TABS.indexOf(id))
  }, [activeId, setActiveId])

  const onPageSelected = useCallback(({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    setActiveId(TABS[nativeEvent.position])
  }, [setActiveId])

  const setHotTotal = useCallback((total: number) => {
    setTotal(totalInfo => ({ ...totalInfo, hot: total }))
  }, [])
  const setNewTotal = useCallback((total: number) => {
    setTotal(totalInfo => ({ ...totalInfo, new: total }))
  }, [])

  return (
    <View style={[styles.content, isTablet && styles.tabletContent]}>
      <Header musicInfo={musicInfo}>
        {supported && (
          <View style={styles.controls}>
            <View style={styles.tabs}>
              <GlassTabs compact items={tabs} value={activeId} onChange={toggleTab} />
            </View>
            <HeaderButton icon="refresh" label={t('charts_retry')} onPress={() => { refreshRef.current?.() }} />
          </View>
        )}
      </Header>
      {onSync && (
        <View style={[styles.banner, { borderColor: divider, borderRadius: radii.card }]}>
          <Glass radius={radii.card} variant="chip" />
          <AppIcon name="repeat" size={20} color={accent} />
          <Text size={13} style={styles.notice} accessibilityLiveRegion="polite">{t('comment_song_changed')}</Text>
          <SpringPressable
            accessibilityRole="button"
            contentStyle={[styles.sync, { backgroundColor: accent }]}
            onPress={() => {
              haptic.tick()
              onSync()
            }}
          >
            <Text size={13} color={primaryText} style={styles.syncText}>{t('comment_sync_now')}</Text>
          </SpringPressable>
        </View>
      )}
      {!supported
        ? <View style={styles.unsupported}>
            <Text color={theme['c-650']}>{t('comment_not support')}</Text>
          </View>
        : <PagerView ref={pagerViewRef} initialPage={TABS.indexOf(activeId)} onPageSelected={onPageSelected} style={styles.pagerView}>
            {TABS.map(id => (
              <View key={id} collapsable={false} style={styles.pageStyle}>
                <CommentPage id={id} active={activeId == id} musicInfo={musicInfo}
                  onUpdateTotal={id == 'hot' ? setHotTotal : setNewTotal} refreshRef={refreshRef} />
              </View>
            ))}
          </PagerView>}
    </View>
  )
}

const styles = StyleSheet.create({
  content: { flex: 1 },
  tabletContent: { width: '100%', maxWidth: 880, alignSelf: 'center' },
  controls: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  tabs: { flex: 1 },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 16,
    marginBottom: 8,
    paddingLeft: 14,
    paddingRight: 8,
    paddingVertical: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  notice: { flex: 1, fontWeight: '500' },
  sync: { paddingHorizontal: 13, minHeight: 36, justifyContent: 'center', borderRadius: 18 },
  syncText: { fontWeight: '700' },
  unsupported: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pagerView: {
    flex: 1,
  },
  pageStyle: {
    overflow: 'hidden',
  },
})
