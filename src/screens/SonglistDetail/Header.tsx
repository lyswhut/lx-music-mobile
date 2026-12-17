import { type Context, useContext, useEffect, useMemo, useState } from 'react'
import { Animated, Image as RNImage, Platform, ScrollView, StyleSheet, View, VirtualizedList } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import Image, { defaultHeaders } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useI18n } from '@/lang'
import { type ListDetailInfo } from '@/store/songlist/state'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import ActionBar, { type usePlaylistPlayback } from './ActionBar'
import { useListInfo } from './state'

// OnlineList owns the FlatList. RN 0.73 exposes its scroll view to the header via this context.
const ListContext = VirtualizedList.contextType as Context<{ getOutermostParentListRef: () => { getScrollRef: () => ScrollView } }>
const { attachNativeEvent } = Animated as typeof Animated & {
  attachNativeEvent: (ref: ScrollView, name: string, mapping: Parameters<typeof Animated.event>[0]) => { detach: () => void }
}

interface Props {
  detail: ListDetailInfo['info']
  isTablet: boolean
  topInset: number
  coverSize: number
  scrollY: Animated.Value
  playback: ReturnType<typeof usePlaylistPlayback>
}

export default ({ detail, isTablet, topInset, coverSize, scrollY, playback }: Props) => {
  const t = useI18n()
  const { theme, divider, cardBg, radii } = useGlassColors()
  const reduced = useReducedMotion()
  const list = useContext(ListContext)
  const [showIntro, setShowIntro] = useState(false)
  const info = useListInfo()
  const title = detail.name ?? info.name
  const author = [detail.author, info.author].find(Boolean) ?? t('nav_songlist')
  const description = [detail.desc, info.desc].find(Boolean)
  const plays = [detail.play_count, info.play_count].find(Boolean)
  const playCount = plays && t('today_plays', { count: plays })
  const artUri = [info.img, detail.img].find(Boolean)

  useEffect(() => {
    const scroll = list.getOutermostParentListRef().getScrollRef()
    scroll.setNativeProps({ scrollEventThrottle: 16 })
    const attachment = attachNativeEvent(scroll, 'onScroll', [{ nativeEvent: { contentOffset: { y: scrollY } } }])
    return () => { attachment.detach() }
  }, [list, scrollY])

  const motion = useMemo(() => {
    const interpolate = (inputRange: number[], outputRange: number[]) => scrollY.interpolate({ inputRange, outputRange, extrapolate: 'clamp' })
    return {
      glow: {
        transform: [
          { translateY: interpolate([-160, 0, coverSize], [Platform.OS == 'ios' ? -120 : 0, 0, 48]) },
          { scale: interpolate([-160, 0], [1.42, 1]) },
        ],
      },
      cover: {
        opacity: interpolate([0, coverSize * 0.45, coverSize], [1, 0.84, 0]),
        transform: [{ scale: interpolate([0, coverSize], [1, 0.88]) }],
      },
    }
  }, [coverSize, scrollY])
  const frame = { backgroundColor: cardBg, borderRadius: radii.card, shadowColor: theme.isDark ? '#000000' : '#2b2031' }

  return (
    <View style={[styles.header, isTablet && styles.tabletHeader, { paddingTop: topInset }]}>
      {!!artUri && (
        <Animated.View pointerEvents="none" style={[styles.ambientWrap, isTablet ? { bottom: 0 } : { height: topInset + coverSize + 48 }, !reduced && motion.glow]}>
          <RNImage source={{ uri: artUri, headers: defaultHeaders }} resizeMode="cover" blurRadius={34}
            style={[styles.ambientArt, { opacity: theme.isDark ? 0.3 : 0.23 }]} />
          <RNImage source={cardFadeImage} resizeMode="stretch" style={[styles.ambientFade, { tintColor: theme['c-content-background'] }]} />
        </Animated.View>
      )}
      <Animated.View style={[styles.coverFrame, frame, { width: coverSize }, !reduced && motion.cover]}>
        <View style={[styles.coverShadow, frame]}>
          <Image
            nativeID={`${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_to_${info.id}`}
            url={artUri}
            style={[styles.cover, { borderRadius: radii.card }]}
          />
          <View pointerEvents="none" style={[styles.highlight, { borderRadius: radii.card }]} />
        </View>
      </Animated.View>
      <View style={isTablet && styles.tabletInfo}>
        <View nativeID={NAV_SHEAR_NATIVE_IDS.songlistDetail_title}>
          <Text size={24} style={[styles.title, isTablet && styles.tabletTitle]} numberOfLines={2} accessibilityRole="header">{title}</Text>
          <SpringPressable
            scaleTo={0.97}
            contentStyle={[styles.subtitle, isTablet && styles.tabletSubtitle]}
            onPress={() => { setShowIntro(true) }}
            accessibilityRole="button"
            accessibilityLabel={t('songlist_intro')}
          >
            <Text size={14} color={theme['c-650']} numberOfLines={1} style={styles.author}>
              {[author, playCount].filter(Boolean).join(' · ')}
            </Text>
            <AppIcon name="chevron-right" size={16} color={theme['c-500']} />
          </SpringPressable>
        </View>
        <View style={isTablet && styles.tabletActions}>
          <ActionBar {...playback} />
        </View>
      </View>
      {showIntro && (
        <GlassSheet title={t('songlist_intro')} onClose={() => { setShowIntro(false) }}>
          <ScrollView style={styles.scroll} contentContainerStyle={styles.intro}>
            <View style={styles.summary}>
              <Image url={artUri} style={styles.thumbnail} />
              <View style={styles.metadata}>
                <Text size={17} style={styles.introTitle}>{title}</Text>
                <Text size={14} color={theme['c-750']}>{author}</Text>
                {!!playCount && <Text size={13} color={theme['c-650']}>{playCount}</Text>}
              </View>
            </View>
            {!!description && (
              <Text selectable style={[styles.description, { borderTopColor: divider }]}>{description}</Text>
            )}
          </ScrollView>
        </GlassSheet>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  tabletHeader: { flexDirection: 'row', alignItems: 'center', gap: 32, paddingLeft: 80, paddingRight: 28, paddingBottom: 16 },
  tabletInfo: { flex: 1 },
  tabletTitle: { textAlign: 'left', marginTop: 0, fontSize: 32, lineHeight: 40 },
  tabletSubtitle: { justifyContent: 'flex-start', minHeight: 44, marginBottom: 16 },
  tabletActions: { maxWidth: 520 },
  ambientWrap: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  ambientArt: { width: '100%', height: '100%' },
  ambientFade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 150, width: '100%' },
  coverFrame: {
    aspectRatio: 1,
    alignSelf: 'center',
    elevation: 10,
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.18,
    shadowRadius: 20,
  },
  coverShadow: {
    flex: 1,
    elevation: 3,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.14,
    shadowRadius: 5,
  },
  highlight: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 0.75,
    borderColor: 'rgba(255,255,255,0.25)',
    borderTopColor: 'rgba(255,255,255,0.50)',
  },
  cover: { width: '100%', height: '100%' },
  title: { textAlign: 'center', fontWeight: '700', letterSpacing: -0.5, marginTop: 18 },
  subtitle: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2, paddingVertical: 8, marginBottom: 10 },
  author: { flexShrink: 1, fontWeight: '500' },
  scroll: { flexShrink: 1 },
  intro: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 24, gap: 18 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  thumbnail: { width: 76, height: 76, borderRadius: 12 },
  metadata: { flex: 1, gap: 4 },
  introTitle: { fontWeight: '700', letterSpacing: -0.2 },
  description: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16, lineHeight: 24 },
})
