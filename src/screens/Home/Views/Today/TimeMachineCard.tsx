import { Image as RNImage, Pressable, StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { GLASS_RADII, useGlassColors } from '@/components/common/Glass'
import HorizontalRail from '@/components/common/HorizontalRail'
import Image, { defaultHeaders } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useTimeMachine } from '@/core/music/timeMachine'
import { type Message, useI18n } from '@/lang'
import { coverUrl } from '@/utils/cover'
import { haptic } from '@/utils/haptics'
import { useResponsive } from '@/utils/responsive'
import { playCollection } from '../TrackCollection'

export default ({ onEdit, paired }: { onEdit: () => void, paired: boolean }) => {
  const t = useI18n()
  const { isWide } = useResponsive()
  const { theme, accent, surface, hairline, specularTop } = useGlassColors()
  const result = useTimeMachine()
  if (!result) return null

  const { dateLabel, labelKey, tracks } = result
  const title = t(labelKey as keyof Message)
  const single = tracks.length == 1
  const size = isWide ? 136 : 108
  const leadPic = coverUrl(tracks[0]?.meta.picUrl, 220)
  const playFrom = (index: number) => {
    haptic.tick()
    playCollection('timemachine__' + dateLabel, tracks, index, title)
  }

  return (
    <View style={[styles.section, paired && styles.grow]}>
      <Glass radius={GLASS_RADII.card} variant="bar" />
      {!!leadPic && (
        <RNImage
          accessible={false}
          blurRadius={34}
          source={{ uri: leadPic, headers: defaultHeaders }}
          style={[styles.ambient, { opacity: theme.isDark ? 0.14 : 0.09 }]}
        />
      )}
      <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />
      <View style={styles.header}>
        <Pressable accessibilityRole="header" onLongPress={onEdit} style={styles.heading}
          accessibilityActions={[{ name: 'longpress', label: t('home_edit_title') }]}
          onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName == 'longpress') onEdit() }}>
          <View style={styles.labels}>
            <View style={styles.sectionLabel}>
              <AppIcon name="history" size={14} color={accent} accessible={false} />
              <Text size={11.5} color={accent} style={styles.label}>{t('home_section_timemachine')}</Text>
            </View>
            <View style={[styles.stamp, { backgroundColor: surface, borderColor: hairline }]}>
              <Text size={11} color={theme['c-650']} style={styles.date}>{dateLabel}</Text>
            </View>
          </View>
          <Text size={19} style={styles.title}>{title}</Text>
        </Pressable>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_all')} scaleTo={0.88}
          contentStyle={[styles.play, { backgroundColor: theme['c-primary-alpha-900'], borderColor: hairline, borderTopColor: specularTop }]}
          onPress={() => { playFrom(0) }}>
          <Glass radius={19} variant="chip" />
          <AppIcon name="play" filled size={17} color={accent} style={styles.playIcon} />
        </SpringPressable>
      </View>
      <HorizontalRail contentContainerStyle={[styles.rail, { gap: isWide ? 14 : 12 }]}>
        {tracks.slice(0, isWide ? 8 : 4).map((song, index) => (
          <SpringPressable key={song.id} accessibilityRole="button" accessibilityLabel={`${song.name} · ${song.singer}`}
            style={single ? styles.grow : { width: size }} contentStyle={single ? styles.single : styles.track} onPress={() => { playFrom(index) }}>
            <View>
              <Image url={coverUrl(song.meta.picUrl, isWide ? 480 : 220)} style={[styles.art, single && styles.small, { borderColor: hairline }]} />
              {!single && (
                <View style={styles.indexBadge}>
                  <Text size={10} color="#fff" style={styles.number}>{String(index + 1).padStart(2, '0')}</Text>
                </View>
              )}
            </View>
            <View style={[styles.info, single && styles.grow]}>
              <Text size={14} numberOfLines={1} style={styles.name}>{song.name}</Text>
              <Text size={12.5} numberOfLines={1} color={theme['c-650']}>{song.singer}</Text>
            </View>
          </SpringPressable>
        ))}
      </HorizontalRail>
    </View>
  )
}

const styles = StyleSheet.create({
  section: { marginTop: 22, paddingVertical: 16, borderRadius: GLASS_RADII.card, overflow: 'hidden', gap: 14 },
  ambient: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%' },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: GLASS_RADII.card, borderWidth: StyleSheet.hairlineWidth },
  header: { flexDirection: 'row', alignItems: 'center', marginLeft: 16, marginRight: 14, gap: 10 },
  heading: { flex: 1, gap: 5 },
  labels: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8, rowGap: 4 },
  sectionLabel: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  label: { fontWeight: '600', letterSpacing: 0.3 },
  stamp: { maxWidth: '100%', paddingHorizontal: 8, paddingVertical: 2.5, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  date: { fontVariant: ['tabular-nums'], fontWeight: '600', letterSpacing: 0.3, includeFontPadding: false },
  title: { fontWeight: '700', letterSpacing: -0.35, textAlign: 'left' },
  play: { width: 38, height: 38, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  playIcon: { paddingLeft: 2 },
  rail: { flexGrow: 1, paddingHorizontal: 16 },
  grow: { flex: 1 },
  single: { flexDirection: 'row', alignItems: 'center', gap: 13 },
  track: { gap: 8 },
  art: { width: '100%', aspectRatio: 1, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  small: { width: 62, height: 62, borderRadius: 12 },
  indexBadge: { position: 'absolute', left: 7, bottom: 7, paddingHorizontal: 6, paddingVertical: 2, backgroundColor: 'rgba(14,14,20,0.56)', borderRadius: 6, borderWidth: StyleSheet.hairlineWidth, borderColor: 'rgba(255,255,255,0.22)' },
  number: { fontVariant: ['tabular-nums'], fontWeight: '700', letterSpacing: 0.5, includeFontPadding: false },
  info: { gap: 2 },
  name: { fontWeight: '600', letterSpacing: -0.15 },
})
