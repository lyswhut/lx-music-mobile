import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, useWindowDimensions, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import FilterTabs from '@/components/common/FilterTabs'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet, { type GlassSheetType } from '@/components/common/GlassSheet'
import Image from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import useQualityTag from '@/components/OnlineList/useQualityTag'
import { useSourceListI18n } from '@/components/SourceSelector'
import { LIST_IDS } from '@/config/constant'
import { playNext } from '@/core/player/player'
import { addTempPlayList } from '@/core/player/tempPlayList'
import { useI18n } from '@/lang'
import playerState from '@/store/player/state'
import { toNewMusicInfo } from '@/utils'
import { coverUrl } from '@/utils/cover'
import { searchMusic } from '@/utils/musicSdk'
import { toast } from '@/utils/tools'

export interface QuickToggleSourceInfo {
  musicInfo: LX.Music.MusicInfo
  listId?: string
}

export interface QuickToggleSourceModalType {
  show: (info: QuickToggleSourceInfo) => void
}

type Song = LX.Music.MusicInfoOnline
interface SourceGroup {
  source: LX.OnlineSource
  list: Song[]
}

const Candidate = ({ song, onPlay }: { song: Song, onPlay: (song: Song) => void }) => {
  const t = useI18n()
  const { theme, accent, divider, radii } = useGlassColors()
  const quality = useQualityTag(song)
  return (
    <SpringPressable accessibilityRole="button" accessibilityHint={t('play')} scaleTo={0.98}
      contentStyle={styles.row} onPress={() => { onPlay(song) }}>
      <Image url={coverUrl(song.meta.picUrl, 220)} style={[styles.cover, { borderRadius: radii.art }]} />
      <View style={[styles.details, { borderColor: divider }]}>
        <View style={styles.info}>
          <View style={styles.heading}>
            <Text size={16} numberOfLines={1} style={styles.name}>{song.name}</Text>
            {quality.type && (
              <View style={[styles.quality, { backgroundColor: theme['c-primary-alpha-900'] }]}>
                <Text size={10} color={accent} style={styles.bold}>{quality.text}</Text>
              </View>
            )}
          </View>
          <Text size={13} numberOfLines={1} color={theme['c-650']}>
            {[song.singer, song.meta.albumName].filter(Boolean).join(' · ')}
          </Text>
        </View>
        <Text size={12} color={theme['c-650']} style={styles.duration}>{song.interval}</Text>
        <MaterialIcons name="play-arrow" size={21} color={accent} />
      </View>
    </SpringPressable>
  )
}

const SourceSheet = ({ musicInfo, onClose }: { musicInfo: LX.Music.MusicInfo, onClose: () => void }) => {
  const t = useI18n()
  const { theme, accent, surface, radii } = useGlassColors()
  const { height } = useWindowDimensions()
  const sheet = useRef<GlassSheetType>(null)
  const switching = useRef(false)
  const [result, setResult] = useState<SourceGroup[] | 'loading' | 'error'>('loading')
  const [source, setSource] = useState<LX.OnlineSource>()
  const loading = result === 'loading'
  const groups = Array.isArray(result) ? result : []
  const tabs = useSourceListI18n(groups.map(group => group.source))
  const matches = groups.filter(group => group.list.length)
  const active = groups.find(group => group.source == source) ??
    matches.find(group => group.source != musicInfo.source) ?? matches[0] ?? groups[0]

  useEffect(() => {
    if (!loading) return
    let cancelled = false
    void searchMusic({ name: musicInfo.name, singer: musicInfo.singer, source: '' })
      .then((results: Array<{ source: LX.OnlineSource, list: unknown[] }>) => {
        if (cancelled) return
        // The SDK omits failed sources. Successful searches can return empty lists.
        setResult(results.length ? results.map(({ source, list }) => ({
          source,
          list: list.map(item => toNewMusicInfo(item) as Song),
        })) : 'error')
      }).catch(() => {
        if (!cancelled) setResult('error')
      })
    return () => { cancelled = true }
  }, [loading, musicInfo])

  const play = (candidate: Song) => {
    if (switching.current) return
    switching.current = true
    const hasTrack = !!playerState.playMusicInfo.musicInfo
    addTempPlayList([{ listId: LIST_IDS.PLAY_LATER, musicInfo: candidate, isTop: true }])
    if (hasTrack) void playNext()
    toast(t('quick_toggle_source_playing', { source: t(`source_${candidate.source}`) }))
    sheet.current!.dismiss()
  }

  return (
    <GlassSheet ref={sheet} onClose={onClose} title={(
      <View style={styles.info}>
        <Text accessibilityRole="header" size={20} numberOfLines={1} style={styles.title}>{t('quick_toggle_source_title')}</Text>
        <Text size={13} color={theme['c-650']} numberOfLines={1}>{[musicInfo.name, musicInfo.singer].filter(Boolean).join(' · ')}</Text>
      </View>
    )}>
      <View style={[styles.body, { height: Math.min(480, height * 0.57) }]}>
        {active && <FilterTabs compact items={tabs} value={active.source} onChange={setSource} />}
        {active?.list.length ? (
          <FlatList key={active.source} data={active.list} keyExtractor={item => item.id}
            contentContainerStyle={styles.list} renderItem={({ item }) => <Candidate song={item} onPlay={play} />} />
        ) : (
          <View style={styles.status}>
            {loading && <ActivityIndicator color={accent} />}
            {result === 'error' ? (
              <SpringPressable accessibilityRole="button" onPress={() => { setResult('loading') }}
                contentStyle={[styles.retry, { backgroundColor: surface, borderRadius: radii.pill }]}>
                <MaterialIcons name="refresh" size={20} color={accent} />
                <Text color={accent} style={styles.name}>{t('list_error')}</Text>
              </SpringPressable>
            ) : (
              <Text color={theme['c-650']}>{t(loading ? 'list_loading' : 'no_item')}</Text>
            )}
          </View>
        )}
      </View>
    </GlassSheet>
  )
}

export default forwardRef<QuickToggleSourceModalType, {}>((_props, ref) => {
  const [song, setSong] = useState<LX.Music.MusicInfo>()
  useImperativeHandle(ref, () => ({
    show({ musicInfo }) { setSong(musicInfo) },
  }), [])
  return song ? <SourceSheet key={song.id} musicInfo={song} onClose={() => { setSong(undefined) }} /> : null
})

const styles = StyleSheet.create({
  title: { fontWeight: '700', letterSpacing: -0.35 },
  body: { flexShrink: 1 },
  list: { paddingHorizontal: 20, paddingBottom: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  cover: { width: 46, height: 46 },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 66, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  info: { flex: 1, gap: 3 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  name: { flexShrink: 1, fontWeight: '500' },
  quality: { borderRadius: 6, paddingHorizontal: 5, paddingVertical: 2 },
  bold: { fontWeight: '600' },
  duration: { fontVariant: ['tabular-nums'] },
  status: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, paddingHorizontal: 20 },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 44, paddingHorizontal: 16, paddingVertical: 10 },
})
