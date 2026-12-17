import { Image as RNImage, StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { GLASS_RADII, useGlassColors } from '@/components/common/Glass'
import Image, { defaultHeaders } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { play } from '@/core/player/player'
import { playRecent, useRecentTracks } from '@/core/player/recent'
import { useI18n } from '@/lang'
import { useIsPlay, usePlayerMusicInfo, useProgress } from '@/store/player/hook'
import { formatPlayTime2 } from '@/utils/common'
import { coverUrl } from '@/utils/cover'
import { haptic } from '@/utils/haptics'

export default ({ onEdit, paired }: { onEdit: () => void, paired: boolean }) => {
  const t = useI18n()
  const { theme, accent, divider, hairline, specularTop } = useGlassColors()
  const current = usePlayerMusicInfo()
  const playing = useIsPlay()
  const recent = useRecentTracks()
  const { nowPlayTime, maxPlayTime } = useProgress(!playing)
  if (playing || (!current.id && !recent.length)) return null

  const { name, singer } = current.id ? current : recent[0]
  const pic = coverUrl(current.id ? current.pic : recent[0].meta.picUrl, paired ? 480 : 220)
  const progress = current.id && maxPlayTime ? Math.min(1, nowPlayTime / maxPlayTime) : 0
  const resume = () => {
    haptic.tick()
    if (current.id) play()
    else void playRecent(recent, 0)
  }

  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={`${t('continue_listening')} · ${name} · ${singer}`}
      accessibilityActions={[{ name: 'longpress', label: t('home_edit_title') }]}
      onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName == 'longpress') onEdit() }}
      scaleTo={0.985} style={paired ? styles.column : styles.section} contentStyle={styles.row}
      onPress={resume} onLongPress={onEdit}>
      <Glass radius={GLASS_RADII.card} variant="bar" />
      <View>
        {!!pic && <RNImage accessible={false} blurRadius={24} style={styles.halo}
          source={{ uri: pic.startsWith('/') ? 'file://' + pic : pic, headers: defaultHeaders, cache: 'force-cache' }} />}
        <Image url={pic} style={[styles.art, paired && styles.largeArt, { borderColor: hairline }]} />
      </View>
      <View style={styles.info}>
        <View style={styles.eyebrow}>
          <Text size={11.5} color={accent} style={styles.title} numberOfLines={1}>{t('home_section_continue')}</Text>
          {progress > 0 && <Text size={11} numberOfLines={1} adjustsFontSizeToFit color={theme['c-650']} style={styles.time}>{formatPlayTime2(nowPlayTime)}</Text>}
        </View>
        <Text size={16} style={styles.name} numberOfLines={1}>{name}</Text>
        <Text size={13} color={theme['c-650']} numberOfLines={1}>{singer}</Text>
        {progress > 0 && (
          <View style={[styles.bar, { backgroundColor: divider }]}>
            <View style={[styles.fill, { backgroundColor: accent, width: `${progress * 100}%` }]} />
          </View>
        )}
      </View>
      <View style={[styles.play, { backgroundColor: theme['c-primary-alpha-900'], borderColor: hairline, borderTopColor: specularTop }]}>
        <Glass radius={20} variant="chip" />
        <AppIcon name="play" filled size={18} color={accent} />
      </View>
      <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  section: { marginTop: 14 },
  column: { flex: 1, marginTop: 18 },
  row: { flexGrow: 1, flexDirection: 'row', alignItems: 'center', padding: 14, gap: 13, borderRadius: GLASS_RADII.card, overflow: 'hidden' },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: GLASS_RADII.card, borderWidth: StyleSheet.hairlineWidth },
  halo: { position: 'absolute', left: -12, top: -8, width: 84, height: 84, borderRadius: 42, opacity: 0.18 },
  art: { width: 60, height: 60, borderRadius: 12, borderWidth: StyleSheet.hairlineWidth },
  largeArt: { width: 80, height: 80, borderRadius: 14 },
  info: { flex: 1, gap: 2 },
  eyebrow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  title: { flexShrink: 1, fontWeight: '600', letterSpacing: 0.3 },
  time: { flexShrink: 0, minWidth: 50, textAlign: 'right', fontVariant: ['tabular-nums'], fontWeight: '500' },
  name: { fontWeight: '600', letterSpacing: -0.25 },
  bar: { height: 3, marginTop: 5, borderRadius: 1.5, overflow: 'hidden' },
  fill: { height: 3, borderRadius: 1.5 },
  play: { width: 40, height: 40, borderRadius: 20, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', paddingLeft: 2, overflow: 'hidden' },
})
