import { memo, useState, useSyncExternalStore } from 'react'
import { SelectionMark } from './MultipleModeBar'
import { StyleSheet, View, TouchableOpacity } from 'react-native'
import FavoriteButton from '@/components/FavoriteButton'
import MusicAddModal from '@/components/MusicAddModal/MusicAddModal'
import AppIcon from '@/components/common/AppIcon'
import Text from '@/components/common/Text'
import { coverUrl } from '@/utils/cover'
import Badge from '@/components/common/Badge'
import SwipeableTrackRow from '@/components/common/SwipeableTrackRow'
import { handlePlayLater, useTrackActions } from './listAction'
import useQualityTag from './useQualityTag'
import { useI18n } from '@/lang'
import { useGlassColors } from '@/components/common/Glass'
import { useIsPlay } from '@/store/player/hook'
import playerState from '@/store/player/state'
import Image from '@/components/common/Image'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import { scaleSizeH } from '@/utils/pixelRatio'
import { LIST_ITEM_HEIGHT } from '@/config/constant'
import { toast, type RowInfo } from '@/utils/tools'

export const ITEM_HEIGHT = Math.max(68, scaleSizeH(LIST_ITEM_HEIGHT + 14))

export const QualityBadge = ({ item }: { item: LX.Music.MusicInfoOnline }) => {
  const tag = useQualityTag(item)
  return tag.type ? <View style={styles.badge}><Badge type={tag.type}>{tag.text}</Badge></View> : null
}

const subscribeTrack = (notify: () => void) => {
  global.state_event.on('playerMusicInfoChanged', notify)
  return () => { global.state_event.off('playerMusicInfoChanged', notify) }
}

const ActiveTrackOverlay = memo(({ radius }: { radius: number }) => {
  const playing = useIsPlay()
  return (
    <View pointerEvents="none" style={[styles.playingOverlay, { borderRadius: radius }]}>
      <PlayingIndicator playing={playing} size={15} />
    </View>
  )
})

export default memo(({ item, index, variant, downloaded, onPress, onLongPress, onShowMenu, checked, rowInfo, isShowAlbumName, isShowInterval }: {
  item: LX.Music.MusicInfoOnline
  index: number
  variant?: 'chart' | 'search' | 'best' | 'offline'
  downloaded: boolean
  showSource?: boolean
  onPress: (item: LX.Music.MusicInfoOnline, index: number) => void
  onLongPress: (item: LX.Music.MusicInfoOnline, index: number) => void
  onShowMenu: (item: LX.Music.MusicInfoOnline, index: number) => void
  checked?: boolean
  rowInfo: RowInfo
  isShowAlbumName: boolean
  isShowInterval: boolean
}) => {
  const { theme, radii } = useGlassColors()
  const active = useSyncExternalStore(subscribeTrack, () => playerState.musicInfo.id == item.id)

  const t = useI18n()
  const ranked = variant == 'chart'
  const best = variant == 'best'
  const selecting = checked != null
  const [adding, setAdding] = useState(false)
  const playNext = () => {
    handlePlayLater([item], 'next')
    toast(`${t('swipe_play_next')} · ${item.name}`)
  }
  const select = () => { onLongPress(item, index) }
  const { favorite, toggleFavorite, preview, accessibilityActions, onAccessibilityAction } = useTrackActions(item, {
    playNext, select, add: () => { setAdding(true) }, more: () => { onShowMenu(item, index) },
  })

  const subtitle = best
    ? [t('search_type_music'), item.singer].filter(Boolean).join(' · ')
    : [item.singer, isShowAlbumName && item.meta.albumName].filter(Boolean).join(' · ')

  const row = (
    <View style={[styles.listItem, {
      height: ITEM_HEIGHT,
      backgroundColor: checked ? theme['c-primary-background-hover'] : 'transparent',
    }]}>
      <View style={[styles.divider, { backgroundColor: theme['c-150'], left: best ? 20 : ranked ? 116 : variant ? 82 : 0, right: variant ? 20 : 0 }]} />
      <TouchableOpacity style={styles.listItemLeft} accessibilityRole={selecting ? 'checkbox' : 'button'}
        accessibilityState={selecting ? { checked } : undefined}
        accessibilityActions={selecting ? undefined : accessibilityActions}
        onAccessibilityAction={selecting ? undefined : onAccessibilityAction}
        onPress={() => { onPress(item, index) }} onLongPress={selecting ? select : preview}>
        {!!variant || !!item.meta.picUrl
          ? (
            <View style={[styles.artwork, !!variant && styles.cover, ranked && styles.chartArt, { borderRadius: radii.art }]}>
              <Image url={coverUrl(item.meta.picUrl, 220)} style={[StyleSheet.absoluteFill, { borderRadius: radii.art }]} />
              {active && <ActiveTrackOverlay radius={radii.art} />}
            </View>
            )
          : <Text style={styles.sn} size={14} color={theme['c-font-label']}>{index + 1}</Text>}
        {ranked && <Text style={styles.rank} size={index > 98 ? 14 : 18} color={index < 3 ? theme['c-primary'] : theme['c-750']}>{index + 1}</Text>}
        <View style={styles.itemInfo}>
          <View style={styles.heading}>
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} size={variant ? 17 : 14} style={styles.name} color={active ? theme['c-primary'] : theme['c-font']}>{item.name}</Text>
            <QualityBadge item={item} />
          </View>
          <View style={styles.listItemSingle}>
            {downloaded && <View style={styles.badge}><Badge type="offline">{t('badge_offline')}</Badge></View>}
            <Text style={styles.listItemSingleText} size={best ? 14 : variant ? 13 : 12} color={theme['c-650']} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}>{subtitle}</Text>
          </View>
        </View>
        {
          !best && isShowInterval ? (
            <Text style={styles.interval} size={12} color={theme['c-500']} numberOfLines={1}>{item.interval}</Text>
          ) : null
        }
        {selecting && <SelectionMark checked={checked} />}
      </TouchableOpacity>
      {!selecting && !!variant && <FavoriteButton song={item} />}
      {!selecting && !variant && <TouchableOpacity accessibilityLabel={global.i18n.t('play')} style={{ ...styles.play, backgroundColor: theme['c-100'] }} onPress={() => { onPress(item, index) }}>
        <AppIcon name="play" filled size={14} color={theme['c-font']} />
      </TouchableOpacity>}
      {!selecting && <TouchableOpacity accessibilityLabel={t('list_selection_more')} accessibilityRole="button" onPress={preview} style={[styles.moreButton, !!variant && styles.more]}>
        <AppIcon name="more" color={theme[variant ? 'c-font' : 'c-600']} size={variant ? 24 : 20} />
      </TouchableOpacity>}
    </View>
  )
  return (
    <View style={{ width: rowInfo.rowWidth }}>
      <SwipeableTrackRow enabled={!selecting} onSwipeRight={playNext} onSwipeLeft={() => { void toggleFavorite() }}
        leftLabel={t(favorite ? 'swipe_unfavorite' : 'swipe_favorite')} leftIcon={favorite ? 'favorite-border' : 'favorite'}>
        {row}
      </SwipeableTrackRow>
      {adding && <MusicAddModal songs={[item]} listId="" isMove={false} onClose={() => { setAdding(false) }} />}
    </View>
  )
}, (prevProps, nextProps) => {
  return !!(prevProps.item === nextProps.item &&
    prevProps.index === nextProps.index &&
    prevProps.variant === nextProps.variant &&
    prevProps.downloaded === nextProps.downloaded &&
    prevProps.isShowAlbumName === nextProps.isShowAlbumName &&
    prevProps.isShowInterval === nextProps.isShowInterval &&
    nextProps.checked === prevProps.checked &&
    (nextProps.checked == null || nextProps.onLongPress === prevProps.onLongPress)
  )
})

const styles = StyleSheet.create({
  listItem: {
    // width: '100%',
    flexDirection: 'row',
    flexWrap: 'nowrap',
    // paddingLeft: 10,
    paddingRight: 2,
    alignItems: 'center',
  },
  divider: { position: 'absolute', bottom: 0, height: StyleSheet.hairlineWidth },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 6, minWidth: 0 },
  badge: { flexShrink: 1, minWidth: 0 },
  interval: { fontVariant: ['tabular-nums'], flexShrink: 1, minWidth: 0 },
  name: {
    minWidth: 0,
    flexShrink: 1,
    fontWeight: '500',
  },
  rank: { width: 46, textAlign: 'center', fontWeight: 'bold', fontVariant: ['tabular-nums'] },
  cover: { width: 50, height: 50, marginLeft: 20 },
  chartArt: { marginRight: 0 },
  more: { width: 48, paddingRight: 14, paddingLeft: 8, alignItems: 'center' },
  artwork: {
    width: 44,
    height: 44,
    marginLeft: 15,
    marginRight: 12,
    overflow: 'hidden',
  },
  playingOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(12, 12, 18, 0.48)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  play: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingLeft: 2,
    marginLeft: 5,
  },
  listItemLeft: {
    alignSelf: 'stretch',
    minWidth: 0,
    flex: 1,
    flexGrow: 1,
    flexShrink: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  sn: {
    width: 54,
    fontVariant: ['tabular-nums'],
    // fontSize: 12,
    textAlign: 'center',
    // backgroundColor: 'rgba(0,0,0,0.2)',
    paddingLeft: 3,
    paddingRight: 3,
  },
  itemInfo: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    paddingRight: 2,
    // paddingTop: 10,
    // paddingBottom: 10,
  },
  // listItemTitle: {
  //   // backgroundColor: 'rgba(0,0,0,0.2)',
  //   flexGrow: 0,
  //   flexShrink: 1,
  //   // fontSize: 15,
  // },
  listItemSingle: {
    minWidth: 0,
    paddingTop: 2,
    flexDirection: 'row',
    alignItems: 'center',
    // alignItems: 'flex-end',
    // backgroundColor: 'rgba(0,0,0,0.2)',
  },
  listItemTimeLabel: {
    marginRight: 5,
    fontWeight: '400',
  },
  listItemSingleText: {
    minWidth: 0,
    // fontSize: 13,
    // paddingTop: 2,
    flexGrow: 0,
    flexShrink: 1,
    fontWeight: '400',
  },
  listItemBadge: {
    // fontSize: 10,
    paddingLeft: 5,
    paddingTop: 2,
    alignSelf: 'flex-start',
  },
  listItemRight: {
    flexGrow: 0,
    flexShrink: 0,
    flexBasis: 'auto',
    justifyContent: 'center',
  },
  moreButton: {
    height: '100%',
    minWidth: 44,
    paddingHorizontal: 10,
    // paddingTop: 10,
    // paddingBottom: 10,
    // backgroundColor: 'rgba(0,0,0,0.2)',
    justifyContent: 'center',
  },
})
