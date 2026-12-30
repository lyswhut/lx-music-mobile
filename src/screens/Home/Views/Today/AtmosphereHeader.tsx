import { useEffect, useState, type ReactNode } from 'react'
import { Animated, Easing, StyleSheet, useAnimatedValue, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { getDayPeriod } from '@/core/homeLayout'
import { type LocalizedText, type SolarTermSnapshot, pickLocaleText } from '@/core/solarTerms'
import { type WeatherData } from '@/core/weather'
import { isIOS } from '@/utils/tools'
import { type Message, useI18n } from '@/lang'

export const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
export const temperature = { morning: '#E5A14A', afternoon: '#5BB4A2', dusk: '#E68B77', night: '#9396E3' }
// An 18px radial alpha mask keeps the glow soft without blurring each frame.
export const glowMask = { uri: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAABIAAAASCAQAAAD8x0bcAAAAvUlEQVR4nJXSsYmEUBAA0MUVMRHMTH6yuQ380BKMNzU3twwb+H3YgSVsC7awwTsWWe4Ojrt/TDTwmBlm5uLyd3xPC6VKpVT8jAq1VicIOq36E77JVSPoRYNB1Asa16+o0LiJRpPZbDKKbpqz2olqQXS3WCXJanEXBfUbFVq90SLZ7HabZDHqta9aL1TqRJPV5uFweNisJlGnPFElGMyS3eHp6bBLZoOg+gfKapc1eNYKMpeZdZbMA2e+yi/xAZSkg3yeja4vAAAAAElFTkSuQmCC' }
// Ease to rest at both ends and the midpoint. Android always finishes a loop at toValue.
const breathe = (t: number) => t - Math.sin(t * 4 * Math.PI) / (4 * Math.PI)

export const useAmbientLoop = (active: boolean, duration: number, mode: 'breathe' | 'repeat' = 'breathe') => {
  const phase = useAnimatedValue(0)
  useEffect(() => {
    phase.setValue(0)
    if (!active) return
    const loop = Animated.loop(Animated.timing(phase, {
      toValue: 1, duration, easing: mode == 'breathe' ? breathe : Easing.linear, useNativeDriver: true, isInteraction: false,
    }))
    loop.start()
    return () => { loop.stop() }
  }, [active, duration, mode, phase])
  return mode == 'breathe' ? phase.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 1, 0] }) : phase
}

interface Props {
  snapshot: SolarTermSnapshot
  weather: WeatherData | null
  tips: string[]
  showSeasonal: boolean
  active: boolean
  reduced: boolean
  onOpenAlmanac: () => void
  onEdit: () => void
  /** Trailing action pill (e.g. Song Radio), kept distinct from the hero play button below. */
  action?: ReactNode
}

const festivalGreetings: Record<string, LocalizedText> = {
  newYear: { zh_cn: '元旦快乐', zh_tw: '元旦快樂', en_us: 'Happy New Year' },
  chuxi: { zh_cn: '除夕安康', zh_tw: '除夕安康', en_us: 'Warm New Year’s Eve' },
  chunjie: { zh_cn: '新春快乐', zh_tw: '新春快樂', en_us: 'Happy Spring Festival' },
  yuanxiao: { zh_cn: '元宵喜乐', zh_tw: '元宵喜樂', en_us: 'Happy Lantern Festival' },
  qingming: { zh_cn: '清明安康', zh_tw: '清明安康', en_us: 'Peaceful Qingming' },
  duanwu: { zh_cn: '端午安康', zh_tw: '端午安康', en_us: 'Happy Dragon Boat' },
  qixi: { zh_cn: '七夕快乐', zh_tw: '七夕快樂', en_us: 'Happy Qixi' },
  zhongqiu: { zh_cn: '中秋快乐', zh_tw: '中秋快樂', en_us: 'Happy Mid-Autumn' },
  chongyang: { zh_cn: '重阳安康', zh_tw: '重陽安康', en_us: 'Happy Double Ninth' },
  dongzhi: { zh_cn: '冬至安康', zh_tw: '冬至安康', en_us: 'Warm Winter Solstice' },
  christmas: { zh_cn: '圣诞快乐', zh_tw: '聖誕快樂', en_us: 'Merry Christmas' },
}

// Smooth vertical rolling ticker for warm seasonal/weather listening notes.
const RollingTip = ({ tips, active, reduced, color }: { tips: string[], active: boolean, reduced: boolean, color: string }) => {
  const [index, setIndex] = useState(0)
  const [prevIndex, setPrevIndex] = useState<number | null>(null)
  const progress = useAnimatedValue(1)
  const signature = tips.join('|')

  useEffect(() => {
    setIndex(0)
    setPrevIndex(null)
    progress.setValue(1)
  }, [progress, signature])

  useEffect(() => {
    if (!active || reduced || tips.length < 2) return
    let animation: Animated.CompositeAnimation | undefined
    const timer = setInterval(() => {
      setIndex(current => {
        const next = (current + 1) % tips.length
        setPrevIndex(current)
        progress.setValue(0)
        animation?.stop()
        animation = Animated.timing(progress, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
          isInteraction: false,
        })
        animation.start(({ finished }) => {
          if (finished) setPrevIndex(null)
        })
        return next
      })
    }, 4500)
    return () => {
      clearInterval(timer)
      animation?.stop()
    }
  }, [active, progress, reduced, tips.length])

  const current = tips[index % tips.length] ?? ''
  const previous = prevIndex != null ? tips[prevIndex % tips.length] : null

  return (
    <View style={styles.tipViewport}>
      {previous != null && !reduced && (
        <Animated.View pointerEvents="none" style={[styles.tipLine, {
          opacity: progress.interpolate({ inputRange: [0, 0.75, 1], outputRange: [1, 0, 0] }),
          transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [0, -11] }) }],
        }]}>
          <Text size={13.5} color={color} numberOfLines={1} style={styles.tagline}>{previous}</Text>
        </Animated.View>
      )}
      <Animated.View style={[styles.tipLine, !reduced && {
        opacity: progress.interpolate({ inputRange: [0, 0.25, 1], outputRange: [0, 0.65, 1] }),
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [11, 0] }) }],
      }]}>
        <Text size={13.5} color={color} numberOfLines={1} style={styles.tagline}>{current}</Text>
      </Animated.View>
    </View>
  )
}

// Scheme 1: Unified Apple-style large greeting header directly on the full-bleed canvas.
// Replaces the rigid "首页" + "早安" split with one cohesive editorial header.
export default ({ snapshot, weather, tips, showSeasonal, active, reduced, onOpenAlmanac, onEdit, action }: Props) => {
  const t = useI18n()
  const { theme } = useGlassColors()
  const now = snapshot.date
  const period = getDayPeriod()

  if (!showSeasonal) {
    return (
      <View style={styles.minimalWrap}>
        <Text accessibilityRole="header" size={30} numberOfLines={1} style={styles.largeTitle} onLongPress={onEdit}>
          {t('nav_today')}
        </Text>
        {action}
      </View>
    )
  }

  const periodIcon = period == 'night' ? 'moon' : period == 'dusk' ? 'sparkles' : 'sun'
  const occasion = snapshot.festival ?? snapshot.current
  const tint = theme.isDark ? occasion.accentDark : occasion.accentLight
  const festivalTitle = snapshot.festival ? festivalGreetings[snapshot.festival.id] : undefined
  const largeTitle = festivalTitle ? pickLocaleText(festivalTitle) : t(`greeting_short_${period}` as keyof Message)
  const dateText = global.i18n.locale == 'en_us'
    ? `${MONTHS[now.getMonth()]} ${String(now.getDate()).padStart(2, '0')}`
    : `${now.getMonth() + 1}月${now.getDate()}日`
  const weatherSummary = weather
    ? `${Math.round(weather.temperature)}° ${pickLocaleText(weather.label)}`
    : null
  const nextName = pickLocaleText(snapshot.next.name)
  const countdown = snapshot.isTermDay
    ? pickLocaleText({ zh_cn: '今日节气', zh_tw: '今日節氣', en_us: 'Today' })
    : pickLocaleText({
      zh_cn: `距${nextName}${snapshot.daysUntilNext}天`,
      zh_tw: `距${nextName}${snapshot.daysUntilNext}天`,
      en_us: `${nextName} ${snapshot.daysUntilNext}d`,
    })
  const occasionName = pickLocaleText(occasion.name)
  const tagline = pickLocaleText(occasion.tagline)
  const metaParts = [dateText, weatherSummary, occasionName, countdown].filter(Boolean)

  return (
    <View style={styles.wrap}>
      <View style={styles.eyebrowRow}>
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={metaParts.join(' · ')}
          accessibilityActions={[{ name: 'longpress', label: t('home_edit_title') }]}
          onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName == 'longpress') onEdit() }}
          scaleTo={0.985}
          style={styles.metaWrap}
          contentStyle={styles.meta}
          onPress={onOpenAlmanac}
          onLongPress={onEdit}
        >
          {weather
            ? <MaterialIcons name={weather.icon} size={14} color={tint} />
            : <AppIcon name={periodIcon} size={13.5} color={tint} accessible={false} />}
          <Text size={12.5} numberOfLines={1} adjustsFontSizeToFit={isIOS} minimumFontScale={0.85} color={theme['c-650']} style={styles.metaText}>
            {dateText}
            {weatherSummary ? ` · ${weatherSummary}` : ''}
          </Text>
          <View style={[styles.termChip, { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.09)' : 'rgba(60,60,67,0.07)' }]}>
            <View style={[styles.termDot, { backgroundColor: tint }]} />
            <Text size={11} color={tint} numberOfLines={1} style={styles.termName}>{occasionName}</Text>
          </View>
          <Text size={11.5} numberOfLines={1} adjustsFontSizeToFit={isIOS} minimumFontScale={0.85} color={theme['c-550']} style={styles.countdown}>{countdown}</Text>
          <AppIcon name="chevron-right" size={12} color={theme['c-450']} accessible={false} />
        </SpringPressable>
      </View>

      <View style={styles.titleRow}>
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={`${largeTitle} · ${tagline}`}
          scaleTo={0.985}
          style={styles.titleWrap}
          onPress={onOpenAlmanac}
          onLongPress={onEdit}
        >
          <Text accessibilityRole="header" size={30} numberOfLines={1} adjustsFontSizeToFit style={styles.largeTitle}>
            {largeTitle}
          </Text>
        </SpringPressable>
        {action}
      </View>

      <SpringPressable
        accessibilityRole="button"
        accessibilityLabel={`${occasionName} · ${tagline}`}
        scaleTo={0.99}
        contentStyle={styles.tipRow}
        onPress={onOpenAlmanac}
        onLongPress={onEdit}
      >
        <RollingTip tips={tips.length ? tips : [tagline]} active={active} reduced={reduced} color={theme['c-650']} />
      </SpringPressable>
    </View>
  )
}

const styles = StyleSheet.create({
  minimalWrap: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, paddingTop: 6, paddingBottom: 8 },
  wrap: { paddingTop: 4, paddingBottom: 2, gap: 4 },
  eyebrowRow: { flexDirection: 'row', alignItems: 'center', minHeight: 24 },
  metaWrap: { flex: 1 },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 5, minHeight: 24 },
  metaText: { flexShrink: 1, fontVariant: ['tabular-nums'], fontWeight: '500' },
  termChip: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 7, paddingVertical: 1.5, borderRadius: 9 },
  termDot: { width: 4.5, height: 4.5, borderRadius: 2.25 },
  termName: { fontWeight: '700', letterSpacing: 0.1 },
  countdown: { flexShrink: isIOS ? 1 : 0, fontVariant: ['tabular-nums'], fontWeight: '500' },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12, marginTop: 1 },
  titleWrap: { flex: 1 },
  largeTitle: { fontWeight: '800', letterSpacing: -0.85, includeFontPadding: false },
  tipRow: { flexDirection: 'row', alignItems: 'center', minHeight: 22 },
  tipViewport: { flex: 1, height: 22, justifyContent: 'center', overflow: 'hidden' },
  tipLine: { position: 'absolute', left: 0, right: 0 },
  tagline: { fontWeight: '400', letterSpacing: -0.1 },
})
