import { memo } from 'react'
import { SelectionMark } from '@/components/OnlineList/MultipleModeBar'
import { useTrackActions } from '@/components/OnlineList/listAction'
import useQualityTag from '@/components/OnlineList/useQualityTag'
import { StyleSheet, View, TouchableOpacity } from 'react-native'
import { LIST_ITEM_HEIGHT } from '@/config/constant'
import FavoriteButton from '@/components/FavoriteButton'
import AppIcon from '@/components/common/AppIcon'
import Badge from '@/components/common/Badge'
import { useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import SwipeableTrackRow from '@/components/common/SwipeableTrackRow'
import { coverUrl } from '@/utils/cover'
import { type RowInfo } from '@/utils/tools'
import { useIsPlay } from '@/store/player/hook'
import { useI18n } from '@/lang'
import { scaleSizeH } from '@/utils/pixelRatio'
import Text from '@/components/common/Text'

export const ITEM_HEIGHT = Math.max(68, scaleSizeH(LIST_ITEM_HEIGHT + 14))

const TrackIndicator = ({ color }: { color: string }) => {
  const isPlay = useIsPlay()
  return <PlayingIndicator playing={isPlay} color={color} size={16} />
}

const ActiveCoverIndicator = memo(() => {
  const isPlay = useIsPlay()
  return (
    <View pointerEvents="none" style={styles.playingOverlay}>
      <PlayingIndicator playing={isPlay} size={15} />
    </View>
  )
})

const QualityBadge = ({ item }: { item: LX.Music.MusicInfoOnline }) => {
  const { type, text } = useQualityTag(item)
  return type ? <View style={styles.badge}><Badge type={type}>{text}</Badge></View> : null
}

export default memo(({ item, index, activeIndex, onPress, onShowMenu, onLongPress, onPlayLater, onAdd, onRemove, offline, checked, rowInfo, isShowAlbumName, isShowInterval }: {
  item: LX.Music.MusicInfo
  index: number
  activeIndex: number
  onPress: (item: LX.Music.MusicInfo, index: number) => void
  onLongPress: (item: LX.Music.MusicInfo, index: number) => void
  onShowMenu: (item: LX.Music.MusicInfo, index: number) => void
  onPlayLater: (item: LX.Music.MusicInfo) => void
  onAdd: (songs: LX.Music.MusicInfo[]) => void
  onRemove: (item: LX.Music.MusicInfo) => void
  offline: boolean
  checked?: boolean
  rowInfo: RowInfo
  isShowAlbumName: boolean
  isShowInterval: boolean
}) => {
  const { theme, radii, divider } = useGlassColors()
  const t = useI18n()

  const selecting = checked != null
  const active = activeIndex == index
  const select = () => { onLongPress(item, index) }
  const playNext = () => { onPlayLater(item) }
  const remove = () => { onRemove(item) }
  const { preview, accessibilityActions, onAccessibilityAction } = useTrackActions(item, {
    playNext, select, remove, add: () => { onAdd([item]) },
  })

  const singer = [item.singer, isShowAlbumName && item.meta.albumName].filter(Boolean).join(' · ')

  const row = (
    <View style={[styles.listItem, checked && { backgroundColor: theme['c-primary-background-hover'] }]}>
      <View style={[styles.divider, { backgroundColor: divider }]} />
      <TouchableOpacity style={styles.listItemLeft} accessibilityRole={selecting ? 'checkbox' : 'button'}
        accessibilityState={selecting ? { checked } : undefined}
        accessibilityActions={selecting ? undefined : accessibilityActions}
        onAccessibilityAction={selecting ? undefined : onAccessibilityAction}
        onPress={() => { onPress(item, index) }} onLongPress={selecting ? select : preview}>
        {item.meta.picUrl
          ? <View style={[styles.cover, { borderRadius: radii.art }]}>
              <Image url={coverUrl(item.meta.picUrl, 220)} style={StyleSheet.absoluteFill} />
              {active && <ActiveCoverIndicator />}
            </View>
          : <View style={styles.number}>
              {active
                ? <TrackIndicator color={theme['c-primary']} />
                : <Text size={15} color={theme['c-700']}>{index + 1}</Text>}
            </View>}
        <View style={styles.itemInfo}>
          <View style={styles.line}>
            <Text size={17} style={styles.name} color={active ? theme['c-primary'] : theme['c-font']} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{item.name}</Text>
            {offline && <View style={styles.badge}><Badge type="offline">{t('badge_offline')}</Badge></View>}
          </View>
          <View style={styles.line}>
            {item.source != 'local' && <QualityBadge item={item} />}
            <Text size={14} style={styles.subtitle} color={theme['c-700']} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{singer}</Text>
          </View>
        </View>
        {isShowInterval && <Text style={styles.interval} size={12} color={theme['c-700']} numberOfLines={1}>{item.interval}</Text>}
        {selecting && <SelectionMark checked={checked} />}
      </TouchableOpacity>
      {!selecting && <FavoriteButton song={item} />}
      {!selecting && <TouchableOpacity accessibilityLabel={t('list_selection_more')} accessibilityRole="button" onPress={() => { onShowMenu(item, index) }} style={styles.moreButton}>
        <AppIcon name="more" size={24} color={theme['c-font']} />
      </TouchableOpacity>}
    </View>
  )

  return (
    <View style={{ width: rowInfo.rowWidth }}>
      <SwipeableTrackRow enabled={!selecting} onSwipeRight={playNext} onSwipeLeft={remove} leftTone="danger">
        {row}
      </SwipeableTrackRow>
    </View>
  )
}, (prevProps, nextProps) => {
  return !!(prevProps.item === nextProps.item &&
    prevProps.index === nextProps.index &&
    prevProps.offline === nextProps.offline &&
    prevProps.isShowAlbumName === nextProps.isShowAlbumName &&
    prevProps.isShowInterval === nextProps.isShowInterval &&
    prevProps.activeIndex != nextProps.index &&
    nextProps.activeIndex != nextProps.index &&
    nextProps.checked === prevProps.checked &&
    (nextProps.checked == null || nextProps.onLongPress === prevProps.onLongPress)
  )
})


const styles = StyleSheet.create({
  listItem: { flexDirection: 'row', alignItems: 'center', height: ITEM_HEIGHT },
  divider: { position: 'absolute', bottom: 0, left: 82, right: 20, height: StyleSheet.hairlineWidth },
  listItemLeft: { alignSelf: 'stretch', flex: 1, minWidth: 0, flexDirection: 'row', alignItems: 'center', marginLeft: 20, gap: 12 },
  cover: { width: 50, height: 50, overflow: 'hidden' },
  playingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(12, 12, 18, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  number: { width: 50, alignItems: 'center', justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', minWidth: 0 },
  name: { fontWeight: '500', flexShrink: 1, minWidth: 0, marginRight: 5 },
  subtitle: { flexShrink: 1, minWidth: 0 },
  badge: { flexShrink: 1, minWidth: 0 },
  interval: { flexShrink: 1, minWidth: 0, fontVariant: ['tabular-nums'] },
  itemInfo: { flex: 1, flexShrink: 1, minWidth: 0, gap: 2 },
  moreButton: { width: 48, height: '100%', paddingRight: 7, alignItems: 'center', justifyContent: 'center' },
})
