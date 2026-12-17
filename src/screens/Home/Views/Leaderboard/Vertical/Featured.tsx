import { memo, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Image, type ScrollView, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop } from '@/components/common/Glass'
import HorizontalRail from '@/components/common/HorizontalRail'
import { defaultHeaders } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { getListDetail } from '@/core/leaderboard'
import { useI18n } from '@/lang'
import { coverUrl } from '@/utils/cover'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'
import GenreArt from '../../GenreArt'
import { handlePlay } from '../listAction'
import { type Chart } from './ChartSheet'

const GAP = 14
const INSET = 20

interface Props {
  width: number
  boards: Chart[]
  active: string
  covers: Record<string, LX.Music.MusicInfoOnline>
  onSelect: (board: Chart) => void
}

const Card = memo(({ board, art, width, wide, prefetch, track, selected, onPress }: {
  board: Chart
  art: number
  width: number
  wide: boolean
  prefetch: boolean
  track?: LX.Music.MusicInfoOnline
  selected: boolean
  onPress: () => void
}) => {
  const t = useI18n()
  const [playing, setPlaying] = useState(false)
  const [preview, setPreview] = useState<LX.Music.MusicInfoOnline | null>()
  useEffect(() => {
    if (!prefetch || track !== undefined || preview !== undefined) return
    void getListDetail(board.id, 1).then(detail => { setPreview(detail.list[0] ?? null) }, () => { setPreview(null) })
  }, [prefetch, board.id, preview, track])
  const play = () => {
    setPlaying(true)
    void handlePlay(board.id).catch(() => { toast(t('load_failed')) }).finally(() => { setPlaying(false) })
  }
  const first = track ?? preview
  const url = coverUrl(first?.meta.picUrl, 960)

  return (
    <View style={[styles.cardWrap, { width }]}>
      <View style={[styles.card, wide ? styles.wideCard : styles.phoneCard]}>
        <Backdrop style={StyleSheet.absoluteFill} pointerEvents="none">
          <GenreArt index={art} />
          {!!url && <Image source={{ uri: url, headers: defaultHeaders }} style={styles.art} resizeMode="cover" />}
          <Image source={cardFadeImage} resizeMode="stretch" style={styles.art} />
        </Backdrop>
        <SpringPressable
          style={styles.bodyWrap}
          contentStyle={styles.body}
          scaleTo={0.985}
          onPress={onPress}
          accessibilityRole="tab"
          accessibilityState={{ selected }}
          accessibilityLabel={board.name}
        >
          <View style={[styles.brand, wide && { maxWidth: width - 90 }]}>
            <Glass radius={14} variant="artwork" onArtwork live />
            <AppIcon name="chart" filled={selected} size={14} color="#fff" />
            <Text color="#fff" size={12} style={styles.category} numberOfLines={1}>{t(board.category)}</Text>
          </View>
          <View style={[styles.caption, !wide && styles.phoneCaption]}>
            <Text size={wide ? 22 : 25} color="#fff" style={styles.name} numberOfLines={2}>{board.name}</Text>
            {!!first && <Text size={13} color="#ffffffea" numberOfLines={1}>{t('charts_first')} · {first.name} — {first.singer}</Text>}
          </View>
        </SpringPressable>
        <SpringPressable
          style={[styles.playWrap, wide ? styles.topPlay : styles.bottomPlay]}
          contentStyle={styles.play}
          scaleTo={0.88}
          accessibilityRole="button"
          accessibilityLabel={t('play_all') + ' ' + board.name}
          disabled={playing}
          onPress={play}
        >
          <Glass radius={24} variant="artwork" onArtwork live />
          {playing ? <ActivityIndicator color="#fff" /> : <AppIcon name="play" filled size={26} color="#fff" style={styles.icon} />}
        </SpringPressable>
      </View>
    </View>
  )
})

export default ({ width, boards, active, covers, onSelect }: Props) => {
  const { isWide, isTablet, gridColumns } = useResponsive()
  const reduced = useReducedMotion()
  const rail = useRef<ScrollView>(null)
  const dragging = useRef(false)
  const available = width - INSET * 2
  const columns = isWide ? gridColumns(214, isTablet ? 4 : 2, available) : 1
  const cardWidth = isWide
    ? (available - (columns - 1) * GAP) / columns
    : boards.length > 1 ? Math.round(width * 0.8) : available
  const step = cardWidth + GAP
  const position = boards.findIndex(board => board.id == active)
  const firstVisible = Math.min(position, Math.max(0, boards.length - columns))
  useEffect(() => {
    rail.current?.scrollTo({ x: firstVisible * step, animated: !reduced })
  }, [firstVisible, reduced, step])

  return (
    <HorizontalRail
      ref={rail}
      contentContainerStyle={[styles.rail, { paddingRight: isWide ? INSET : width - cardWidth - INSET }]}
      onContentSizeChange={() => { rail.current?.scrollTo({ x: firstVisible * step, animated: false }) }}
      snapToInterval={step}
      decelerationRate="fast"
      disableIntervalMomentum
      onScrollBeginDrag={() => { dragging.current = true }}
      onMomentumScrollEnd={({ nativeEvent }) => {
        if (!dragging.current) return
        dragging.current = false
        const index = Math.round(nativeEvent.contentOffset.x / step)
        if (index == firstVisible) return
        const board = boards[index]
        if (board && board.id != active) onSelect(board)
      }}
    >
      {boards.map((board, index) => (
        <Card
          key={board.id}
          board={board}
          art={index % 6}
          width={cardWidth}
          wide={isWide}
          prefetch={isWide
            ? index != position && index >= firstVisible && index < firstVisible + columns
            : Math.abs(index - position) == 1}
          track={covers[board.id]}
          selected={board.id == active}
          onPress={() => { onSelect(board) }}
        />
      ))}
    </HorizontalRail>
  )
}

const styles = StyleSheet.create({
  rail: { gap: GAP, paddingLeft: INSET, paddingVertical: 6 },
  cardWrap: {
    borderRadius: 22,
    elevation: 6,
    shadowColor: '#1b1726',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
  },
  card: { overflow: 'hidden', borderRadius: 22, backgroundColor: '#33303b' },
  phoneCard: { aspectRatio: 1.85, maxHeight: 218 },
  wideCard: { height: 188 },
  art: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  bodyWrap: { flex: 1 },
  body: { flex: 1, justifyContent: 'space-between', alignItems: 'flex-start', padding: 16 },
  brand: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 14,
    gap: 3,
    paddingVertical: 5,
    paddingLeft: 8,
    paddingRight: 11,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 1.4,
    borderColor: 'rgba(255,255,255,0.42)',
  },
  category: { fontWeight: '600', flexShrink: 1 },
  caption: { width: '100%', gap: 3 },
  phoneCaption: { paddingRight: 58 },
  name: { fontWeight: '800', letterSpacing: -0.6 },
  playWrap: { position: 'absolute', right: 16 },
  topPlay: { top: 16 },
  bottomPlay: { bottom: 16 },
  play: {
    borderRadius: 24,
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: 'rgba(255,255,255,0.62)',
    borderWidth: StyleSheet.hairlineWidth * 1.6,
    overflow: 'hidden',
  },
  icon: { paddingLeft: 2 },
})
