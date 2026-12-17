import { useEffect, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Badge from '@/components/common/Badge'
import { GLASS_RADII, useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { QualityBadge } from '@/components/OnlineList/ListItem'
import { setNavActiveId } from '@/core/common'
import { hasDislike } from '@/core/dislikeList'
import { getHomeChart, NEW_RELEASES } from '@/core/leaderboard'
import { hasDownload } from '@/core/music/offline'
import { useI18n } from '@/lang'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { coverUrl } from '@/utils/cover'
import { saveLeaderboardSetting } from '@/utils/data'
import { haptic } from '@/utils/haptics'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import { AlbumRail } from '../RecentTracks'
import { playCollection } from '../TrackCollection'
import Heading from './Heading'
import type useHomeFeed from './useHomeFeed'

const openNew = () => {
  void saveLeaderboardSetting({ source: 'wy', boardId: NEW_RELEASES }).then(() => {
    global.app_event.showNewReleases()
    setNavActiveId('nav_top')
  })
}

interface Props {
  feed: ReturnType<typeof useHomeFeed>
  connected: boolean
  onEdit: () => void
}

export default ({ feed, connected, onEdit }: Props) => {
  const { theme, accent, surface, divider, hairline } = useGlassColors()
  const { isWide } = useResponsive()
  const pageSize = isWide ? 8 : 5
  const t = useI18n()
  const current = usePlayerMusicInfo()
  const isPlay = useIsPlay()
  const [releases, setReleases] = useState<LX.Music.MusicInfoOnline[]>([])
  const [offset, setOffset] = useState(0)
  const inFeed = feed.chart.id == NEW_RELEASES
  const songs = inFeed ? feed.songs : releases
  const start = offset < songs.length ? offset : 0
  const title = t('home_section_newReleases')

  // The feed already fetches new releases in the morning. Later it switches to a different chart.
  useEffect(() => {
    if (inFeed || !connected || !feed.visible || feed.refreshing || releases.length) return
    let active = true
    void getHomeChart(NEW_RELEASES).then(list => {
      if (active) setReleases(list.filter(song => !hasDislike(song)))
    }, () => { if (active) toast(global.i18n.t('load_failed')) })
    return () => { active = false }
  }, [inFeed, connected, feed.visible, feed.refreshing, releases.length])

  if (!songs.length) return null
  const visible = songs.slice(start, start + pageSize)
  const renderSongs = (size?: number) => visible.map((item, index) => {
    const activeTrack = current.id == item.id
    const last = index == visible.length - 1
    return (
      <SpringPressable
        key={item.id}
        accessibilityRole="button"
        accessibilityLabel={`${item.name} · ${item.singer}`}
        scaleTo={0.985}
        contentStyle={isWide ? [styles.release, { width: size }] : styles.song}
        onPress={() => {
          haptic.tick()
          playCollection('board__' + NEW_RELEASES, songs, start + index, title)
        }}
      >
        {!isWide && <Text size={15} color={activeTrack ? accent : theme['c-550']} style={styles.rank}>{start + index + 1}</Text>}
        <View style={isWide ? styles.albumWrap : styles.artWrap}>
          <Image url={coverUrl(item.meta.picUrl, isWide ? 480 : 220)} style={[isWide ? styles.album : styles.art, { borderColor: hairline }]} />
          {activeTrack && (
            <View style={styles.artOverlay}>
              <PlayingIndicator playing={isPlay} size={15} />
            </View>
          )}
        </View>
        <View style={!isWide && [styles.track, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: divider }]}>
          <View style={[styles.info, !isWide && styles.grow]}>
            <View style={styles.trackLine}>
              <Text numberOfLines={1} size={15.5} color={activeTrack ? accent : theme['c-font']} style={[styles.name, styles.trackName]}>{item.name}</Text>
              <QualityBadge item={item} />
            </View>
            <View style={styles.trackLine}>
              {hasDownload(item.id) && <Badge type="offline">{t('badge_offline')}</Badge>}
              <Text numberOfLines={1} style={styles.singer} size={12.5} color={theme['c-650']}>{item.singer}</Text>
            </View>
          </View>
          {!isWide && <View style={[styles.playPill, { backgroundColor: activeTrack ? theme['c-primary-alpha-900'] : surface }]}>
            {activeTrack
              ? <PlayingIndicator playing={isPlay} color={theme['c-primary']} size={12} />
              : <AppIcon name="play" filled size={13.5} color={accent} />}
          </View>}
        </View>
      </SpringPressable>
    )
  })
  return (
    <>
      <Heading title={title} onPress={openNew} onEdit={onEdit}>
        {songs.length > pageSize && <SpringPressable accessibilityRole="button" contentStyle={styles.cycle}
          onPress={() => {
            haptic.tick()
            setOffset(start + pageSize >= songs.length ? 0 : start + pageSize)
          }}>
          <AppIcon name="refresh" size={14.5} color={accent} />
          <Text size={13.5} color={accent} style={styles.cycleLabel}>{t('daily_changed')}</Text>
        </SpringPressable>}
      </Heading>
      {isWide ? <AlbumRail key={start}>{renderSongs}</AlbumRail> : renderSongs()}
    </>
  )
}

const styles = StyleSheet.create({
  grow: { flex: 1 },
  release: { gap: 8 },
  albumWrap: { borderRadius: GLASS_RADII.card, overflow: 'hidden' },
  album: { width: '100%', aspectRatio: 1, borderRadius: GLASS_RADII.card, borderWidth: StyleSheet.hairlineWidth },
  cycle: { flexDirection: 'row', minHeight: 40, minWidth: 40, justifyContent: 'center', alignItems: 'center', gap: 4, paddingHorizontal: 10 },
  cycleLabel: { fontWeight: '500' },
  song: { flexDirection: 'row', alignItems: 'center', gap: 11 },
  rank: { width: 20, textAlign: 'center', fontWeight: '600', fontVariant: ['tabular-nums'], includeFontPadding: false },
  artWrap: { width: 48, height: 48, borderRadius: 10, overflow: 'hidden' },
  art: { width: 48, height: 48, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  artOverlay: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(12,12,18,0.44)', alignItems: 'center', justifyContent: 'center' },
  track: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 62, gap: 10 },
  info: { gap: 2 },
  trackLine: { flexDirection: 'row', alignItems: 'center' },
  trackName: { flexShrink: 1, marginRight: 6 },
  singer: { flexShrink: 1 },
  name: { fontWeight: '600', letterSpacing: -0.2 },
  playPill: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', paddingLeft: 1 },
})
