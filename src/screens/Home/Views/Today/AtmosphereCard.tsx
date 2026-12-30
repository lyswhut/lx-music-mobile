import { Animated, Image, StyleSheet, View } from 'react-native'
import { cardFadeImage, genresImage } from '@/resources/images'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { getAtmosphereTheme, getDayPeriod } from '@/core/homeLayout'
import { type Message, useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'
import { glowMask, MONTHS, temperature, useAmbientLoop } from './AtmosphereHeader'

const sky = { morning: '#78C9C3', afternoon: '#87A6E5', dusk: '#AD8DDC', night: '#659FCA' }

const Aurora = ({ animate, period }: { animate: boolean, period: keyof typeof temperature }) => {
  const warm = useAmbientLoop(animate, 7000)
  const cool = useAmbientLoop(animate, 10000)
  return (
    <>
      {[warm, cool].map((phase, i) => (
        <Animated.View key={i} style={[styles.glow, i ? styles.cool : styles.warm, {
          transform: [
            { translateX: phase.interpolate({ inputRange: [0, 1], outputRange: i ? [18, -18] : [-14, 14] }) },
            { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: i ? [-8, 8] : [8, -8] }) },
            { scale: phase.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1.08] }) },
          ],
        }]}>
          <Image source={glowMask} resizeMode="stretch" style={[styles.wash, { tintColor: i ? sky[period] : temperature[period] }]} />
        </Animated.View>
      ))}
    </>
  )
}

interface Props {
  animate: boolean
  onEdit: () => void
  onOpenDaily?: () => void
}

// The soft pastel aurora greeting card (Style 2: Atmosphere Card).
export default ({ animate, onEdit, onOpenDaily }: Props) => {
  const t = useI18n()
  const { theme, radii, innerRim, specularTop } = useGlassColors()
  const now = new Date()
  const period = getDayPeriod(now)
  const { colors, greetingKey, subtitleKey, seasonalKey } = getAtmosphereTheme(period, theme.isDark)
  const icon = period == 'night' ? 'moon' : period == 'dusk' ? 'sparkles' : 'sun'

  return (
    <View style={[styles.header, { backgroundColor: colors[0], borderRadius: radii.card }]}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <Image source={cardFadeImage} resizeMode="stretch" style={[styles.wash, { tintColor: colors[1] }]} />
        <Image source={genresImage} blurRadius={32} resizeMode="stretch"
          style={[styles.wash, { opacity: theme.isDark ? 0.14 : 0.09 }]} />
        <Image source={cardFadeImage} resizeMode="stretch"
          style={[styles.light, { opacity: theme.isDark ? 0.08 : 0.55 }]} />
        <Aurora animate={animate} period={period} />
        <View style={[styles.rim, { borderRadius: radii.card, borderColor: innerRim, borderTopColor: specularTop }]} />
      </View>
      <View style={styles.copy}>
        <View style={styles.dateline}>
          <AppIcon name={icon} size={15} color={theme['c-750']} />
          <View style={[styles.dot, { backgroundColor: temperature[period] }]} />
          <Text size={12} numberOfLines={1} adjustsFontSizeToFit color={theme['c-750']} style={styles.date}>
            {`${MONTHS[now.getMonth()]}\u00a0${String(now.getDate()).padStart(2, '0')}`}
          </Text>
          {seasonalKey && (
            <View style={styles.badge}>
              <Glass variant="chip" radius={radii.pill} />
              <Text numberOfLines={1} size={12} style={styles.label}>{t(seasonalKey as keyof Message)}</Text>
            </View>
          )}
        </View>
        <Text accessibilityRole="header" size={23} style={styles.title}>{t(greetingKey as keyof Message)}</Text>
        {onOpenDaily
          ? <SpringPressable accessibilityRole="button" accessibilityLabel={t('daily_title')} hitSlop={6}
              onPress={onOpenDaily} onLongPress={onEdit} contentStyle={styles.subtitle}>
              <Text size={14} color={theme['c-750']} style={styles.label}>{t(subtitleKey as keyof Message)}</Text>
              <AppIcon name="chevron-right" size={14} color={theme['c-750']} />
            </SpringPressable>
          : period != 'morning' && <Text size={14} color={theme['c-750']}>{t(subtitleKey as keyof Message)}</Text>}
      </View>
      <View style={styles.actions}>
        <View pointerEvents="none" style={[styles.groove, { borderColor: innerRim }]} />
        <View pointerEvents="none" style={[styles.halo, { backgroundColor: innerRim }]} />
        <SpringPressable
          accessibilityRole="button"
          accessibilityLabel={t('home_edit_title')}
          scaleTo={0.9}
          contentStyle={styles.edit}
          onPress={() => {
            haptic.tick()
            onEdit()
          }}
        >
          <Glass variant="chip" radius={radii.pill} />
          <AppIcon name="edit" size={19} color={theme['c-750']} />
        </SpringPressable>
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexGrow: 1, overflow: 'hidden', flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 114, paddingHorizontal: 18, paddingVertical: 16 },
  wash: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  glow: { position: 'absolute', width: '85%', height: 238, opacity: 0.24 },
  warm: { top: -118, left: '-15%' },
  cool: { bottom: -104, right: '-10%' },
  light: { position: 'absolute', width: '150%', height: '210%', top: '-50%', left: '-40%', tintColor: '#fff', transform: [{ rotate: '160deg' }] },
  rim: { ...StyleSheet.absoluteFillObject, borderWidth: 0.75 },
  copy: { flex: 1, gap: 5 },
  dateline: { flexDirection: 'row', alignItems: 'center', gap: 7, marginBottom: 2 },
  dot: { width: 4, height: 4, borderRadius: 2 },
  date: { flexShrink: 0, minWidth: 84, fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: 1.4 },
  subtitle: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  title: { fontWeight: '700', letterSpacing: -0.55 },
  actions: { alignItems: 'center', justifyContent: 'center' },
  groove: { position: 'absolute', width: 112, height: 112, borderRadius: 56, borderWidth: 0.75, opacity: 0.6 },
  halo: { position: 'absolute', width: 82, height: 82, borderRadius: 41, opacity: 0.32 },
  badge: { flexShrink: 1, paddingHorizontal: 9, paddingVertical: 3 },
  label: { flexShrink: 1, fontWeight: '600' },
  edit: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
})
