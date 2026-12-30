import { Animated, StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { getDayPeriod } from '@/core/homeLayout'
import { type Message, useI18n } from '@/lang'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { haptic } from '@/utils/haptics'
import { temperature } from './AtmosphereHeader'
import RadioButton from './RadioButton'
import { type Radio } from './useRadio'

interface Props {
  scrollY: Animated.Value
  shown: boolean
  radio: Radio
  reduced: boolean
  showSeasonal?: boolean
  topInset?: number
  onScrollTop: () => void
}

// A floating glass capsule that appears once the unified top greeting scrolls away.
export default ({ scrollY, shown, radio, reduced, showSeasonal = true, topInset = 0, onScrollTop }: Props) => {
  const t = useI18n()
  const { accent, hairline, specularTop } = useGlassColors()
  const current = usePlayerMusicInfo()
  const period = getDayPeriod()
  const icon = period == 'night' ? 'moon' : period == 'dusk' ? 'sparkles' : 'sun'
  const idleTitle = showSeasonal ? t(`greeting_short_${period}` as keyof Message) : t('nav_today')
  const label = radio.playing && current.name ? current.name : idleTitle
  const progress = scrollY.interpolate({ inputRange: [92, 138], outputRange: [0, 1], extrapolate: 'clamp' })

  return (
    <Animated.View
      pointerEvents={shown ? 'box-none' : 'none'}
      importantForAccessibility={shown ? 'auto' : 'no-hide-descendants'}
      style={[styles.wrap, {
        top: topInset + 6,
        opacity: reduced ? (shown ? 1 : 0) : progress,
        transform: reduced ? [] : [
          { translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [-10, 0] }) },
          { scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.95, 1] }) },
        ],
      }]}
    >
      <View style={styles.pillShadow}>
        <View style={styles.pill}>
          <Glass radius={19} variant="bar" live />
          <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={t('nav_today')}
            scaleTo={0.97}
            style={styles.leadWrap}
            contentStyle={styles.lead}
            onPress={() => {
              haptic.tick()
              onScrollTop()
            }}
          >
            {radio.playing
              ? <PlayingIndicator playing color={accent} size={12.5} />
              : showSeasonal
                ? <AppIcon name={icon} size={13.5} color={temperature[period]} accessible={false} />
                : <AppIcon name="home" size={13.5} color={accent} accessible={false} />}
            <Text size={13} numberOfLines={1} style={styles.title}>{label}</Text>
          </SpringPressable>
          <RadioButton radio={radio} variant="compact" />
        </View>
      </View>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', top: 6, left: 0, right: 0, alignItems: 'center', paddingHorizontal: 20 },
  pillShadow: {
    maxWidth: '88%',
    borderRadius: 19,
    elevation: 6,
    shadowColor: '#1b1726',
    shadowOpacity: 0.14,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
  },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    height: 38,
    paddingLeft: 13,
    paddingRight: 5,
    borderRadius: 19,
    overflow: 'hidden',
  },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth },
  leadWrap: { flexShrink: 1 },
  lead: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 34, paddingRight: 2 },
  title: { flexShrink: 1, fontWeight: '600', letterSpacing: -0.15 },
})
