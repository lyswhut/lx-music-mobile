import { StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { usePlayerMusicInfo } from '@/store/player/hook'
import { type Radio } from './useRadio'

interface Props {
  radio: Radio
  /** 'pill' renders the labelled radio chip; 'compact' fits inside the floating scroll capsule. */
  variant?: 'pill' | 'compact'
}

// A frosted wave-labelled capsule so Song Radio never looks like a duplicate Play button.
export default ({ radio, variant = 'pill' }: Props) => {
  const t = useI18n()
  const { theme, accent, hairline, specularTop } = useGlassColors()
  const current = usePlayerMusicInfo()
  if (!radio.visible) return null

  const compact = variant == 'compact'
  const height = compact ? 28 : 32
  const radius = height / 2
  const label = radio.playing
    ? (current.name || t('play_detail_playing'))
    : radio.starting ? t('loading') : radio.title

  if (compact && radio.playing) {
    return (
      <SpringPressable
        accessibilityRole="button"
        accessibilityLabel={`${radio.title} · ${radio.status}`}
        scaleTo={0.9}
        onPress={radio.open}
        contentStyle={[styles.iconOnly, { width: height, height, borderRadius: radius, backgroundColor: theme['c-primary-alpha-900'] }]}
      >
        <Glass radius={radius} variant="chip" />
        <View pointerEvents="none" style={[styles.rim, { borderRadius: radius, borderColor: hairline, borderTopColor: specularTop }]} />
        <AppIcon name="chevron-right" size={14} color={accent} />
      </SpringPressable>
    )
  }

  return (
    <SpringPressable
      accessibilityRole="button"
      accessibilityLabel={`${radio.title} · ${radio.status}`}
      hitSlop={4}
      scaleTo={0.94}
      disabled={radio.starting && !radio.playing}
      onPress={radio.open}
      contentStyle={[
        styles.pill,
        compact && styles.compactPill,
        { height, borderRadius: radius, backgroundColor: theme['c-primary-alpha-900'] },
      ]}
    >
      <Glass radius={radius} variant="chip" />
      <View pointerEvents="none" style={[styles.rim, { borderRadius: radius, borderColor: hairline, borderTopColor: specularTop }]} />
      {radio.playing
        ? <PlayingIndicator playing color={accent} size={11.5} />
        : <AppIcon name={radio.starting ? 'refresh' : 'wave'} size={compact ? 12.5 : 14} color={accent} style={radio.starting && styles.busy} />}
      <Text size={compact ? 12 : 12.5} color={accent} numberOfLines={1} style={[styles.label, compact && styles.compactLabel]}>
        {label}
      </Text>
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5.5,
    paddingHorizontal: 11,
    overflow: 'hidden',
  },
  compactPill: {
    gap: 4.5,
    paddingHorizontal: 9,
  },
  iconOnly: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: StyleSheet.hairlineWidth },
  label: { maxWidth: 118, fontWeight: '600', letterSpacing: -0.1 },
  compactLabel: { maxWidth: 88 },
  busy: { opacity: 0.65 },
})
