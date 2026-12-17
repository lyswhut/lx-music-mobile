import { memo, useState } from 'react'
import { ActivityIndicator, Animated, Image, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, GLASS_RADII, useGlassColors } from '@/components/common/Glass'
import Cover from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { coverUrl } from '@/utils/cover'
import { haptic } from '@/utils/haptics'
import { useResponsive } from '@/utils/responsive'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import { handlePlay } from '@/screens/SonglistDetail/listAction'
import commonState from '@/store/common/state'
import { type ListInfoItem } from '@/store/songlist/state'
import { toast } from '@/utils/tools'

interface Props {
  item: ListInfoItem
  width: number
  thumbnail?: boolean
  position?: Animated.AnimatedInterpolation<number>
}

const parallax = 14

export default memo(({ item, width, thumbnail, position }: Props) => {
  const t = useI18n()
  const { isWide } = useResponsive()
  const { theme, hairline, specularTop } = useGlassColors()
  const [loading, setLoading] = useState(false)
  const subtitle = [item.author, item.total && t('today_tracks', { count: item.total })].filter(Boolean).join(' · ')
  const open = () => { navigations.pushSonglistDetailScreen(commonState.componentIds.home!, item) }
  const play = () => {
    haptic.tick()
    setLoading(true)
    void handlePlay(item.id, item.source, item.name).catch(() => {
      toast(t('load_failed'))
    }).finally(() => { setLoading(false) })
  }
  const art = <Cover
    nativeID={`${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_from_${item.id}`}
    url={coverUrl(item.img, thumbnail ? 480 : 960)}
    style={thumbnail ? styles.thumbnail : styles.cover}
  />
  const rim = <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />

  if (thumbnail) {
    return (
      <SpringPressable style={{ width }} scaleTo={0.96} onPress={open} accessibilityRole="button" accessibilityLabel={item.name}>
        <View style={styles.thumbFrame}>
          {art}
          {rim}
        </View>
        <Text size={15} numberOfLines={1} style={styles.name}>{item.name}</Text>
        <Text size={13} numberOfLines={1} color={theme['c-650']}>{item.author}</Text>
      </SpringPressable>
    )
  }

  return (
    <Animated.View style={[styles.cardWrap, { width }, position && {
      transform: [{ scale: position.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.94, 1, 0.94] }) }],
    }]}>
      <View style={[styles.card, isWide && styles.wideCard]}>
        <Backdrop style={StyleSheet.absoluteFill} pointerEvents="none">
          {position
            ? <Animated.View style={[styles.pan, {
              transform: [{ translateX: position.interpolate({ inputRange: [-1, 1], outputRange: [-parallax, parallax] }) }],
            }]}>{art}</Animated.View>
            : art}
          <Image source={cardFadeImage} resizeMode="stretch" style={styles.cover} />
        </Backdrop>
        {rim}
        <SpringPressable
          style={styles.contentWrap}
          contentStyle={styles.content}
          scaleTo={0.985}
          onPress={open}
          accessibilityRole="button"
          accessibilityLabel={item.name}
        >
          <View style={styles.caption}>
            <Text size={19} color="#fff" style={styles.title} numberOfLines={2} adjustsFontSizeToFit={isWide} minimumFontScale={0.82}>{item.name}</Text>
            <Text size={12.5} color="#ffffffd9" numberOfLines={1}>{subtitle}</Text>
          </View>
        </SpringPressable>
        <SpringPressable
          style={styles.playWrap}
          contentStyle={styles.play}
          scaleTo={0.88}
          accessibilityLabel={`${t('play')} ${item.name}`}
          accessibilityRole="button"
          onPress={play}
          disabled={loading}
        >
          <Glass radius={20} variant="artwork" onArtwork live />
          {loading
            ? <ActivityIndicator color="#fff" />
            : <AppIcon name="play" filled size={20} color="#fff" style={styles.playIcon} />}
        </SpringPressable>
      </View>
    </Animated.View>
  )
})

const styles = StyleSheet.create({
  cardWrap: {
    borderRadius: GLASS_RADII.card,
    elevation: 4,
    shadowColor: '#1b1726',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.13,
    shadowRadius: 14,
  },
  card: { aspectRatio: 1.62, borderRadius: GLASS_RADII.card, overflow: 'hidden', backgroundColor: '#565260' },
  wideCard: { minHeight: 174, maxHeight: 236 },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: GLASS_RADII.card, borderWidth: StyleSheet.hairlineWidth },
  contentWrap: { flex: 1 },
  content: { flex: 1, justifyContent: 'flex-end' },
  caption: { padding: 16, paddingRight: 68 },
  pan: { ...StyleSheet.absoluteFillObject, left: -parallax, right: -parallax },
  cover: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  title: { fontWeight: '700', marginBottom: 4, letterSpacing: -0.35, textShadowColor: '#0006', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 5 },
  playWrap: { position: 'absolute', bottom: 16, right: 16 },
  play: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.48)',
    borderTopColor: 'rgba(255,255,255,0.82)',
    overflow: 'hidden',
  },
  playIcon: { paddingLeft: 2 },
  thumbFrame: {
    width: '100%',
    aspectRatio: 1,
    borderRadius: GLASS_RADII.card,
    overflow: 'hidden',
    elevation: 3,
    shadowColor: '#1b1726',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
  },
  thumbnail: { width: '100%', height: '100%' },
  name: { fontWeight: '600', marginTop: 10, marginBottom: 3, letterSpacing: -0.15 },
})
