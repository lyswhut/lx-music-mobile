import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Platform, StyleSheet, useAnimatedValue, View } from 'react-native'
import OnlineList, { type OnlineListType } from '@/components/OnlineList'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { getListDetail, setListDetail, setListDetailInfo } from '@/core/songlist'
import { useI18n } from '@/lang'
import { useStatusbarHeight } from '@/store/common/hook'
import songlistState, { type ListDetailInfo } from '@/store/songlist/state'
import { MOTION_SPRING } from '@/theme/motion'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { usePlaylistPlayback } from './ActionBar'
import Header from './Header'
import { handlePlay } from './listAction'
import { useListInfo } from './state'

const BACK_SIZE = 44

export default ({ coverSize: phoneCoverSize, onBack }: { coverSize: number, onBack: () => void }) => {
  const listRef = useRef<OnlineListType>(null)
  const t = useI18n()
  const { accent, chipBorder } = useGlassColors()
  const { isTablet, contentMaxWidth } = useResponsive()
  const coverSize = isTablet ? 220 : phoneCoverSize
  const backTop = useStatusbarHeight() + 8
  const barHeight = backTop + BACK_SIZE + 8
  const topInset = isTablet ? backTop + 8 : barHeight
  const pinAt = isTablet ? coverSize - BACK_SIZE : coverSize + 32
  const { source, id, name } = useListInfo()
  const [detail, setDetail] = useState<ListDetailInfo['info']>({})
  const playback = usePlaylistPlayback()
  const reduced = useReducedMotion()
  const scrollY = useAnimatedValue(0, { useNativeDriver: true })
  const offset = useRef(0)
  const touchY = useRef(0)
  const [pinned, setPinned] = useState(false)
  const barOpacity = useMemo(() => scrollY.interpolate({
    inputRange: reduced ? [pinAt - 1, pinAt] : [pinAt - 24, pinAt + 24],
    outputRange: [0, 1],
    extrapolate: 'clamp',
  }), [pinAt, reduced, scrollY])

  useEffect(() => {
    setPinned(offset.current >= pinAt)
    const listener = scrollY.addListener(({ value }) => {
      if ((offset.current >= pinAt) != (value >= pinAt)) setPinned(value >= pinAt)
      offset.current = value
    })
    return () => { scrollY.removeListener(listener) }
  }, [pinAt, scrollY])

  const load = useCallback((page: number, refresh = false) => {
    listRef.current?.setStatus(refresh ? 'refreshing' : 'loading')
    void getListDetail(id, source, page, refresh).then(data => {
      if (!listRef.current) return
      const result = setListDetail(data, id, page)
      if (page == 1) setDetail(result.info)
      listRef.current.setList(result.list, page > 1)
      listRef.current.setStatus(result.maxPage <= page ? 'end' : 'idle')
    }).catch(() => {
      listRef.current?.setStatus('error')
    })
  }, [id, source])

  useEffect(() => {
    setListDetailInfo(source, id)
    load(1)
  }, [id, source, load])

  const loadMore = () => {
    const { list, page } = songlistState.listDetailInfo
    load(list.length ? page + 1 : 1)
  }

  return (
    <View style={[styles.list, isTablet && { width: '100%', maxWidth: contentMaxWidth, alignSelf: 'center' }]}>
      <Backdrop
        style={styles.list}
        onTouchStart={({ nativeEvent }) => { touchY.current = nativeEvent.pageY }}
        onTouchCancel={({ nativeEvent }) => {
          // Android's RefreshControl takes over the drag without emitting negative scroll offsets.
          if (Platform.OS != 'android' || reduced || offset.current > 0 || nativeEvent.pageY <= touchY.current) return
          Animated.sequence([
            Animated.timing(scrollY, { toValue: -112, duration: 260, useNativeDriver: true }),
            Animated.spring(scrollY, { ...MOTION_SPRING.smooth, toValue: 0, overshootClamping: true }),
          ]).start()
        }}
      >
        <OnlineList
          ref={listRef}
          onPlayList={index => { void handlePlay(id, source, detail.name ?? name, songlistState.listDetailInfo.list, index) }}
          onRefresh={() => { load(1, true) }}
          onLoadMore={loadMore}
          progressViewOffset={backTop}
          ListHeaderComponent={<Header detail={detail} isTablet={isTablet} topInset={topInset} coverSize={coverSize} scrollY={scrollY} playback={playback} />}
        />
      </Backdrop>
      <Animated.View
        pointerEvents={pinned ? 'auto' : 'none'}
        accessibilityElementsHidden={!pinned}
        importantForAccessibility={pinned ? 'auto' : 'no-hide-descendants'}
        style={[styles.bar, { height: barHeight, paddingTop: backTop, opacity: barOpacity }]}
      >
        <Glass radius={0} variant="bar" live />
        <Text size={17} numberOfLines={1} style={styles.title}>{detail.name ?? name}</Text>
        <SpringPressable
          style={[styles.miniPlay, { top: backTop }]}
          contentStyle={[styles.back, { borderColor: chipBorder }]}
          scaleTo={0.88}
          disabled={!pinned || playback.disabled || playback.shuffling}
          accessibilityRole="button"
          accessibilityLabel={t('play_all')}
          onPress={() => { void playback.play() }}
        >
          <Glass radius={BACK_SIZE / 2} variant="chip" live />
          <AppIcon name="play" filled size={19} color={accent} />
        </SpringPressable>
      </Animated.View>
      <SpringPressable
        style={[styles.backWrap, { top: backTop }]}
        contentStyle={[styles.back, { borderColor: chipBorder }]}
        scaleTo={0.88}
        accessibilityRole="button"
        accessibilityLabel={t('back')}
        onPress={() => { if (!listRef.current?.exitSelection()) onBack() }}
      >
        <Glass radius={BACK_SIZE / 2} variant="chip" live />
        <AppIcon name="back" size={24} />
      </SpringPressable>
    </View>
  )
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  bar: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    justifyContent: 'center',
    paddingBottom: 8,
    paddingHorizontal: 70,
  },
  title: { fontWeight: '700', textAlign: 'center', letterSpacing: -0.3 },
  miniPlay: { position: 'absolute', right: 16 },
  backWrap: { position: 'absolute', left: 16, zIndex: 1 },
  back: {
    width: BACK_SIZE,
    height: BACK_SIZE,
    borderRadius: BACK_SIZE / 2,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#1b1726',
    shadowOpacity: 0.14,
    shadowRadius: 8,
  },
})
