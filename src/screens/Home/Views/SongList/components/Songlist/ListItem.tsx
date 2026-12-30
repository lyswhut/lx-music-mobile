import { memo, useState } from 'react'
import { ActivityIndicator, Image, StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import Cover, { defaultHeaders } from '@/components/common/Image'
import { openPeekPreview } from '@/components/common/PeekPreviewModal'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import { useI18n } from '@/lang'
import { handlePlay } from '@/screens/SonglistDetail/listAction'
import { type ListInfoItem } from '@/store/songlist/state'
import { TYPOGRAPHY } from '@/theme/typography'
import { coverUrl } from '@/utils/cover'
import { useResponsive } from '@/utils/responsive'
import { toast } from '@/utils/tools'

interface Props {
  item: ListInfoItem
  width: number
  spotlight?: boolean
  onPress: (item: ListInfoItem) => void
}

export default memo(({ item, width, spotlight = false, onPress }: Props) => {
  const t = useI18n()
  const { isTablet } = useResponsive()
  const { theme, divider } = useGlassColors()
  const [playing, setPlaying] = useState(false)
  const artwork = item.img?.replace('{size}', '480')
  const tracks = item.total ? t('today_tracks', { count: item.total }) : ''
  const subtitle = [item.author, tracks].filter(Boolean).join(' · ')
  const open = () => { onPress(item) }
  const play = () => {
    setPlaying(true)
    void handlePlay(item.id, item.source, item.name)
      .catch(() => { toast(t('load_failed')) })
      .finally(() => { setPlaying(false) })
  }
  const peek = () => {
    openPeekPreview({
      kind: 'playlist',
      title: item.name,
      subtitle,
      pic: artwork,
      actions: [
        { id: 'play', label: t('play_all'), icon: 'play', onPress: play },
        { id: 'open', label: t('songlist_open'), icon: 'playlist', onPress: open },
      ],
    })
  }

  const wide = isTablet && spotlight
  const size = spotlight ? Math.min(180, width * 0.38) : width
  const url = coverUrl(artwork, isTablet || spotlight || size > 180 ? 960 : 480)
  const count = !!item.play_count && (
    <View style={[styles.count, !spotlight && styles.countPill]}>
      <AppIcon name="headset" size={12} color="#fff" />
      <Text numberOfLines={1} style={styles.number} color="#fff">{item.play_count}</Text>
    </View>
  )
  const cover = (
    <View style={[styles.cover, wide ? styles.wideCover : { width: size, height: size }, { backgroundColor: theme['c-content-background'] }]}>
      <Cover nativeID={`${NAV_SHEAR_NATIVE_IDS.songlistDetail_pic}_from_${item.id}`} url={url} style={styles.image} />
      <View style={[styles.outline, { borderColor: spotlight ? '#ffffff40' : divider }]} />
      {!spotlight && count}
    </View>
  )

  return (
    <View style={[styles.card, { width }]}>
      <Backdrop>
        <SpringPressable accessibilityRole="button" accessibilityLabel={[item.name, subtitle].filter(Boolean).join(' · ')}
          onPress={open} onLongPress={peek} scaleTo={spotlight ? 0.98 : 0.96} contentStyle={[spotlight && styles.hero, wide && styles.wideHero]}>
          {spotlight
            ? <>
                {!!url && <Image source={{ uri: url, headers: defaultHeaders }} blurRadius={28} style={styles.blur} />}
                {cover}
                <View style={[styles.caption, wide && styles.wideCaption]}>
                  <View style={styles.badge}>
                    <AppIcon name="sparkles" size={13} color="#fff" />
                    <Text size={11} numberOfLines={1} color="#fff" style={styles.badgeText}>{t('songlist_spotlight_badge')}</Text>
                  </View>
                  <Text style={wide ? TYPOGRAPHY.largeTitle : styles.headline} color="#fff" numberOfLines={2}>{item.name}</Text>
                  <Text style={wide ? TYPOGRAPHY.body : styles.description} color="#ffffffdb" numberOfLines={wide ? 2 : 1}>{item.desc ? item.desc : subtitle}</Text>
                  <View style={[styles.stats, wide && styles.wideStats]}>
                    {count}
                    {wide && !!item.desc && <Text style={styles.byline} numberOfLines={1} color="#ffffffdb">{subtitle}</Text>}
                  </View>
                </View>
              </>
            : <>
                {cover}
                <Text style={styles.title} numberOfLines={2}>{item.name}</Text>
                <Text style={styles.subtitle} color={theme['c-650']} numberOfLines={1}>{tracks || item.author}</Text>
              </>}
        </SpringPressable>
      </Backdrop>
      <SpringPressable accessibilityRole="button" accessibilityLabel={`${t('play_all')} ${item.name}`}
        style={spotlight ? [styles.heroPlay, wide && styles.wideHeroPlay] : [styles.gridPlay, { top: size - 42 }]}
        contentStyle={[styles.play, spotlight && styles.largePlay, wide && styles.playAll]} hitSlop={5}
        disabled={playing} scaleTo={0.87} onPress={play}>
        <Glass radius={spotlight ? 22 : 17} variant="artwork" onArtwork live />
        {playing
          ? <ActivityIndicator color="#fff" />
          : <AppIcon name="play" filled color="#fff" size={spotlight ? 23 : 18} style={styles.playIcon} />}
        {wide && <Text style={styles.badgeText} color="#fff">{t('play_all')}</Text>}
      </SpringPressable>
    </View>
  )
})

const styles = StyleSheet.create({
  card: { marginBottom: 20 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 14,
    minHeight: 182,
    backgroundColor: '#242230',
    borderRadius: 22,
    overflow: 'hidden',
  },
  wideHero: { gap: 26, padding: 20 },
  wideCover: { width: '40%', height: 232 },
  blur: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 0.4, transform: [{ scale: 1.08 }] },
  cover: { borderRadius: 16, overflow: 'hidden' },
  image: { width: '100%', height: '100%', borderRadius: 16 },
  outline: { ...StyleSheet.absoluteFillObject, borderWidth: 0.5, borderRadius: 16 },
  caption: { flex: 1, alignSelf: 'stretch', gap: 5 },
  wideCaption: { gap: 10 },
  badge: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 4,
    backgroundColor: '#ffffff26',
    borderRadius: 12,
  },
  badgeText: { fontWeight: '600', flexShrink: 1 },
  headline: { fontSize: 19, fontWeight: '800', letterSpacing: -0.3, lineHeight: 25 },
  description: { ...TYPOGRAPHY.caption, fontWeight: '400' },
  stats: { flex: 1, minHeight: 39, justifyContent: 'flex-end', paddingRight: 48, paddingBottom: 8 },
  wideStats: { flexDirection: 'row', justifyContent: 'flex-start', alignItems: 'flex-end', gap: 12, paddingRight: 144, paddingBottom: 12 },
  byline: { ...TYPOGRAPHY.caption, flexShrink: 1 },
  count: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  countPill: {
    position: 'absolute',
    bottom: 9,
    left: 8,
    maxWidth: '60%',
    borderRadius: 12,
    paddingHorizontal: 7,
    paddingVertical: 3,
    backgroundColor: 'rgba(14,13,21,0.54)',
  },
  number: { ...TYPOGRAPHY.caption, fontVariant: [...TYPOGRAPHY.tabularNums.fontVariant], flexShrink: 1, includeFontPadding: false },
  title: { ...TYPOGRAPHY.body, marginTop: 8, fontWeight: '600', lineHeight: 20 },
  subtitle: { ...TYPOGRAPHY.caption, marginTop: 3, fontWeight: '400' },
  gridPlay: { position: 'absolute', right: 8 },
  heroPlay: { position: 'absolute', right: 14, bottom: 14 },
  wideHeroPlay: { right: 20, bottom: 20 },
  play: { width: 34, height: 34, borderRadius: 17, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' },
  largePlay: { width: 44, height: 44, borderRadius: 22 },
  playAll: { width: 'auto', flexDirection: 'row', gap: 6, paddingHorizontal: 18 },
  playIcon: { paddingLeft: 2 },
})
