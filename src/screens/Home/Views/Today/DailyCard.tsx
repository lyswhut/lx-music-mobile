import { useCallback } from 'react'
import { Animated, Easing, Image as RNImage, StyleSheet, useAnimatedValue, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import Image, { defaultHeaders } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { coverUrl } from '@/utils/cover'
import { MONTHS, useAmbientLoop } from './AtmosphereHeader'
import { SnowCap } from './WeatherCanvas'

interface Props {
  animate: boolean
  day: string
  tracks: LX.Music.MusicInfoOnline[]
  personalized: boolean
  genre?: string
  previous: boolean
  onOpen: () => void
  onEdit: () => void
  onPlay: () => void
  /** Renders the sleek flat horizontal Daily Mix row used by the Classic style. */
  compact?: boolean
  /** Optional seasonal or festival stamp shown on the calendar artwork on special days. */
  stamp?: string
  /** Renders a subtle drifted snow cap along the card's top rim during snowy scenes. */
  snowing?: boolean
  snowResetKey?: number
  reduced?: boolean
  /** Lets the cover stack drift and fan gently with the user's scroll. */
  scrollY?: Animated.Value
}

export default ({ animate, day, tracks, personalized, genre, previous, onOpen, onEdit, onPlay, compact = false, stamp, snowing = false, snowResetKey, reduced = false, scrollY }: Props) => {
  const t = useI18n()
  const { theme, accent, primaryText, radii, hairline, specularTop } = useGlassColors()
  const float = useAmbientLoop(animate, 7200)
  const shiver = useAnimatedValue(0)
  const onSnowShake = useCallback(() => {
    if (reduced) return
    shiver.setValue(0)
    Animated.timing(shiver, {
      toValue: 1,
      duration: 360,
      easing: Easing.linear,
      useNativeDriver: true,
      isInteraction: false,
    }).start(() => { shiver.setValue(0) })
  }, [reduced, shiver])
  const shiverX = shiver.interpolate({
    inputRange: [0, 0.14, 0.3, 0.48, 0.66, 0.84, 1],
    outputRange: [0, -3.5, 3.5, -2.2, 1.8, -0.8, 0],
  })
  const [, month, date] = day.split('-')
  const art = coverUrl(tracks[0].meta.picUrl, 480)
  const sleeves = [
    { position: styles.back, url: coverUrl(tracks[2]?.meta.picUrl, 220), rest: '12deg', fan: ['11deg', '16deg'] },
    { position: styles.middle, url: coverUrl(tracks[1].meta.picUrl, 220), rest: '5deg', fan: ['4.5deg', '7.5deg'] },
    { position: styles.front, url: art, calendar: true },
  ]
  const title = t(previous ? 'daily_cached' : 'daily_title')
  const subtitle = genre ? t('daily_genre', { name: genre }) : t(personalized ? 'daily_intro' : 'daily_popular')
  const count = t('library_count', { n: tracks.length })
  const ink = theme.isDark ? '#fff' : '#17171D'

  if (compact) {
    return (
      <View style={styles.compactRow}>
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={[title, count, subtitle].join(' · ')}
          scaleTo={0.985}
          style={styles.compactLead}
          contentStyle={styles.compactLeadInner}
          onPress={onOpen}
          onLongPress={onEdit}
        >
          <View style={styles.compactStack}>
            {!!tracks[1]?.meta.picUrl && (
              <Image url={coverUrl(tracks[1].meta.picUrl, 220)} style={[styles.compactBack, { borderColor: hairline }]} />
            )}
            <View style={[styles.compactFront, { borderColor: hairline }]}>
              <Image url={coverUrl(tracks[0].meta.picUrl, 220)} style={styles.compactArt} />
              <View style={styles.compactCalendar}>
                <View style={styles.compactBar} />
                <Text size={24} color="#fff" style={styles.compactDate}>{date.padStart(2, '0')}</Text>
              </View>
            </View>
          </View>
          <View style={styles.compactCopy}>
            <View style={styles.titleRow}>
              <Text size={19} numberOfLines={1} style={styles.compactTitle}>{title}</Text>
              <AppIcon name="chevron-right" size={16} color={theme['c-550']} />
            </View>
            <Text size={13} numberOfLines={1} color={theme['c-650']}>{`${count} · ${subtitle}`}</Text>
          </View>
        </SpringPressable>
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={t('play_all')}
          scaleTo={0.88}
          contentStyle={[styles.compactPlay, { backgroundColor: accent }]}
          onPress={onPlay}
        >
          <AppIcon name="play" filled color={primaryText} size={20} style={styles.playIcon} />
        </SpringPressable>
      </View>
    )
  }

  return (
    <Animated.View style={[styles.outer, snowing && styles.snowOuter, !reduced && { transform: [{ translateX: shiverX }] }]}>
      <View style={[styles.card, { borderRadius: radii.card, backgroundColor: theme['c-primary'] }]}>
      <Backdrop pointerEvents="none" style={StyleSheet.absoluteFill}>
        {!!art && <RNImage source={{ uri: art, headers: defaultHeaders }} blurRadius={28} style={styles.ambient} />}
      </Backdrop>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, theme.isDark ? styles.dark : styles.light]}>
        <RNImage source={cardFadeImage} resizeMode="stretch"
          style={[styles.fade, { tintColor: theme.isDark ? '#070812' : '#FFFAF6' }]} />
      </View>
      <SpringPressable accessibilityRole="button" accessibilityLabel={[title, subtitle, count].join(' · ')}
        scaleTo={0.985} style={styles.expand} contentStyle={styles.summary} onPress={onOpen} onLongPress={onEdit}>
        <Animated.View style={[styles.stack, {
          transform: [
            { translateY: float.interpolate({ inputRange: [0, 1], outputRange: [0, -1.8] }) },
            ...(scrollY ? [{ translateY: scrollY.interpolate({ inputRange: [0, 360], outputRange: [0, 16], extrapolate: 'clamp' as const }) }] : []),
          ],
        }]}>
          {sleeves.map(({ position, url, calendar, rest, fan }, index) => (
            <Animated.View key={index} style={[styles.sleeve, position, fan && {
              transform: [{
                rotate: scrollY
                  ? scrollY.interpolate({ inputRange: [0, 300], outputRange: fan, extrapolate: 'clamp' })
                  : rest,
              }],
            }]}>
              <Image url={url} style={styles.art} />
              {calendar && (
                <View style={styles.calendar}>
                  <Text size={10.5} numberOfLines={1} adjustsFontSizeToFit color="#fff" style={styles.month}>{MONTHS[Number(month) - 1]}</Text>
                  <Text size={23} numberOfLines={1} adjustsFontSizeToFit color="#fff" style={styles.date}>{date.padStart(2, '0')}</Text>
                  {!!stamp && (
                    <View style={styles.stamp}>
                      <Text size={9.5} numberOfLines={1} color="#fff" style={styles.stampText}>{stamp}</Text>
                    </View>
                  )}
                </View>
              )}
              <View style={styles.edge} />
            </Animated.View>
          ))}
        </Animated.View>
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text size={22} color={ink} numberOfLines={1} adjustsFontSizeToFit style={styles.title}>{title}</Text>
            <AppIcon name="chevron-right" size={16} color={ink} style={styles.chevron} />
          </View>
          <Text size={13.5} numberOfLines={2} color={ink} style={styles.subtitle}>{subtitle}</Text>
          <View style={styles.countRow}>
            <AppIcon name="wave" size={15} color={ink} style={styles.countIcon} />
            <Text size={12.5} numberOfLines={1} adjustsFontSizeToFit color={ink} style={styles.count}>{count}</Text>
          </View>
        </View>
      </SpringPressable>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_all')} scaleTo={0.88}
        style={styles.playWrap} contentStyle={styles.play} onPress={onPlay}>
        <Glass radius={23} variant="artwork" onArtwork live />
        <View pointerEvents="none" style={styles.lensTint} />
        <AppIcon name="play" filled color="#fff" size={22} style={styles.playIcon} />
      </SpringPressable>
        <View pointerEvents="none" style={[styles.rim, { borderRadius: radii.card, borderColor: hairline, borderTopColor: specularTop }]} />
      </View>
      {snowing && <SnowCap active={animate} reduced={reduced} radius={radii.card} resetKey={snowResetKey} onShake={onSnowShake} />}
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  outer: { flexGrow: 1 },
  snowOuter: { marginTop: 12 },
  card: { flexGrow: 1, overflow: 'hidden' },
  expand: { flexGrow: 1 },
  ambient: { width: '100%', height: '100%', transform: [{ scale: 1.14 }] },
  dark: { backgroundColor: 'rgba(10,11,18,0.52)' },
  light: { backgroundColor: 'rgba(255,253,251,0.68)' },
  fade: { width: '100%', height: '100%', opacity: 0.48 },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: StyleSheet.hairlineWidth },
  summary: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', minHeight: 168, padding: 18, gap: 16 },
  stack: { width: '38%', maxWidth: 146, aspectRatio: 1 },
  sleeve: {
    position: 'absolute',
    width: '86%',
    aspectRatio: 1,
    borderRadius: 15,
    backgroundColor: '#36333E',
    shadowColor: '#150E22',
    shadowOpacity: 0.24,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 5 },
  },
  back: { left: '11%', top: '2%', elevation: 2 },
  middle: { left: '6%', top: '6%', elevation: 4 },
  front: { left: 0, top: '10%', transform: [{ rotate: '-3.5deg' }], elevation: 7 },
  art: { width: '100%', height: '100%', borderRadius: 15 },
  edge: { ...StyleSheet.absoluteFillObject, borderWidth: StyleSheet.hairlineWidth, borderRadius: 15, borderColor: '#FFFFFF59', borderTopColor: '#FFFFFFA6' },
  calendar: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', borderRadius: 15, backgroundColor: 'rgba(9,8,18,0.44)' },
  month: { width: '100%', maxHeight: '35%', textAlign: 'center', fontWeight: '700', letterSpacing: 0.8, includeFontPadding: false },
  date: { width: '100%', maxHeight: '60%', textAlign: 'center', fontWeight: '800', fontVariant: ['tabular-nums'], includeFontPadding: false },
  stamp: { marginTop: 2, paddingHorizontal: 6, paddingVertical: 1.5, borderRadius: 6, backgroundColor: 'rgba(255,255,255,0.2)', borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.38)' },
  stampText: { fontWeight: '700', letterSpacing: 0.4, includeFontPadding: false },
  copy: { flex: 1, alignSelf: 'stretch', paddingTop: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  title: { fontWeight: '700', letterSpacing: -0.45, flexShrink: 1 },
  chevron: { opacity: 0.72 },
  subtitle: { marginTop: 4, marginBottom: 8, fontWeight: '400', opacity: 0.8 },
  countRow: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 46, marginTop: 'auto', paddingRight: 52 },
  countIcon: { opacity: 0.75 },
  count: { flexShrink: 1, fontWeight: '600', opacity: 0.82, fontVariant: ['tabular-nums'] },
  playWrap: { position: 'absolute', right: 16, bottom: 16 },
  play: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: '#14162544',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 4,
    shadowColor: '#161321',
    shadowOpacity: 0.2,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  lensTint: { ...StyleSheet.absoluteFillObject, borderRadius: 23, backgroundColor: '#090B162E', borderWidth: StyleSheet.hairlineWidth, borderColor: '#FFFFFF59', borderTopColor: '#FFFFFFB8' },
  playIcon: { paddingLeft: 2, textShadowColor: '#0004', textShadowRadius: 4, textShadowOffset: { width: 0, height: 1 } },
  compactRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 6 },
  compactLead: { flex: 1 },
  compactLeadInner: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  compactStack: { width: 72, height: 70, justifyContent: 'center' },
  compactBack: { position: 'absolute', left: 10, top: 3, width: 60, height: 60, borderRadius: 13, borderWidth: StyleSheet.hairlineWidth, transform: [{ rotate: '8deg' }], opacity: 0.72 },
  compactFront: { width: 64, height: 64, borderRadius: 14, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, elevation: 4, shadowColor: '#150E22', shadowOpacity: 0.2, shadowRadius: 6, shadowOffset: { width: 0, height: 3 } },
  compactArt: { width: '100%', height: '100%' },
  compactCalendar: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(10,10,16,0.42)', gap: 4 },
  compactBar: { width: 22, height: 3, borderRadius: 1.5, backgroundColor: '#FFFFFFE0' },
  compactDate: { fontWeight: '800', fontVariant: ['tabular-nums'], includeFontPadding: false },
  compactCopy: { flex: 1, gap: 4 },
  compactTitle: { fontWeight: '700', letterSpacing: -0.35, flexShrink: 1 },
  compactPlay: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
})
