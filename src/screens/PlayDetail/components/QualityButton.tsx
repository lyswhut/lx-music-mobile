import { memo, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Animated, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import SpringPressable from '@/components/common/SpringPressable'
import { Icon } from '@/components/common/Icon'
import Text from '@/components/common/Text'
import { getOfflineTrack, type OfflineTrack } from '@/core/music/offline'
import { getPlayQuality, getTrackQualities } from '@/core/music/utils'
import { switchTrackQuality } from '@/core/player/player'
import { useI18n } from '@/lang'
import { usePlayMusicInfo } from '@/store/player/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { isNetworkConnected } from '@/utils/nativeModules/utils'
import { toast } from '@/utils/tools'

type Quality = ReturnType<typeof getTrackQualities>[number]
type Notice = Parameters<typeof global.app_event.sourceNotice>[0]

export const useSourceNotice = () => {
  const [notice, setNotice] = useState<Notice>()
  const fade = useRef(new Animated.Value(0)).current
  const reduced = useReducedMotion()
  useEffect(() => {
    const clear = () => { setNotice(undefined) }
    global.app_event.on('sourceNotice', setNotice)
    global.app_event.on('musicToggled', clear)
    return () => {
      global.app_event.off('sourceNotice', setNotice)
      global.app_event.off('musicToggled', clear)
    }
  }, [])
  useEffect(() => {
    if (!notice) return
    fade.setValue(reduced ? 1 : 0)
    const animation = Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: reduced ? 0 : 140, useNativeDriver: true }),
      Animated.delay(reduced ? 2600 : 2240),
      Animated.timing(fade, { toValue: 0, duration: reduced ? 0 : 220, useNativeDriver: true }),
    ])
    animation.start(({ finished }) => { if (finished) setNotice(undefined) })
    return () => { animation.stop() }
  }, [fade, notice, reduced])
  return { notice, fade }
}

const labels = {
  '128k': '128k',
  '320k': '320k',
  flac: 'FLAC',
  flac24bit: '24-bit',
  hires: 'Hi-Res',
  atmos: 'Atmos',
  master: 'Master',
} as const

export default memo(({ toolbar = false }: { toolbar?: boolean }) => {
  const { musicInfo, quality } = usePlayMusicInfo()
  const apiId = useSettingValue('common.apiSource')
  const [sources, setSources] = useState(global.lx.qualityList)
  useEffect(() => {
    const update = () => { setSources(global.lx.qualityList) }
    global.state_event.on('apiSourceUpdated', update)
    return () => { global.state_event.off('apiSourceUpdated', update) }
  }, [])

  if (!musicInfo || 'progress' in musicInfo || musicInfo.source == 'local') return null
  const choice = quality?.apiId == apiId ? quality : undefined
  const song = choice?.track ?? musicInfo
  const options = getTrackQualities(song, sources, choice?.unavailable ?? [])
  if (!options.length && !quality?.localFormat) return null
  const selected = options.find(type => type == choice?.type)
  return <Picker key={`${apiId}_${musicInfo.id}`} id={musicInfo.id} localFormat={quality?.localFormat}
    song={song} options={options} selected={selected} toolbar={toolbar} />
})

const Picker = ({ id, localFormat, song, options, selected, toolbar }: {
  id: string
  localFormat?: string
  toolbar: boolean
  song: LX.Music.MusicInfoOnline
  options: Quality[]
  selected?: Quality
}) => {
  const [sheet, setSheet] = useState<{ local: OfflineTrack | null, online: boolean }>()
  const [busy, setBusy] = useState(false)
  const { theme, chipBg, chipBorder, accent } = useGlassColors()
  const { notice, fade } = useSourceNotice()
  const t = useI18n()
  const preference = useSettingValue('player.playQuality')
  const current = localFormat ? undefined : selected ?? getPlayQuality(preference, song)
  const label = localFormat ?? (selected ? labels[selected] : t('play_quality_button'))
  const detail = toolbar ? notice?.detail : notice?.label
  const tint = theme['c-primary-alpha-900']
  const close = () => { setSheet(undefined) }
  const open = () => {
    void Promise.all([getOfflineTrack(id), isNetworkConnected()]).then(([local, online]) => {
      if (!local && !online) toast(t('play_quality_offline'))
      else setSheet({ local, online })
    }).catch(() => { toast(t('music_index_error')) })
  }
  const choose = (type: Quality | OfflineTrack, active: boolean) => {
    close()
    if (active || busy) return
    setBusy(true)
    void switchTrackQuality(type).catch(() => {
      toast(t('play_quality_failed'), 'long')
    }).finally(() => { setBusy(false) })
  }

  const row = (type: Quality | OfflineTrack) => {
    const local = typeof type == 'object'
    const active = local ? !!localFormat : current == type
    const size = local ? undefined : song.meta._qualitys[type]?.size
    return (
      <TouchableOpacity
        key={local ? type.uri : type} activeOpacity={0.65} onPress={() => { choose(type, active) }}
        accessibilityRole="radio" accessibilityState={{ checked: active }}
        style={[styles.row, active && { backgroundColor: tint }]}
      >
        <Text size={16} style={[styles.option, active && styles.optionActive]} color={active ? accent : theme['c-font']}>
          {local ? t('music_saved') : t(`play_quality_${type}`)}
        </Text>
        {size ? <Text size={12} color={theme['c-600']}>{size}</Text> : null}
        <Text size={13} style={styles.label} color={active ? accent : theme['c-650']}>{local ? type.format : labels[type]}</Text>
        <View style={styles.check}>{active && <MaterialIcons name="check" size={21} color={accent} />}</View>
      </TouchableOpacity>
    )
  }

  return (
    <>
      <SpringPressable
        style={toolbar ? styles.toolSlot : undefined}
        contentStyle={toolbar ? styles.tool : styles.button}
        scaleTo={0.93}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={`${t('play_quality_title')} · ${detail ?? label}`}
        onPress={open}
      >
        {toolbar && (busy
          ? <ActivityIndicator size={22} color={accent} />
          : <MaterialIcons name={notice ? 'swap-horiz' : 'high-quality'} size={22} color={notice ? accent : theme['c-750']} />)}
        <View style={[styles.pill, toolbar ? styles.compact : styles.expanded, { backgroundColor: chipBg, borderColor: chipBorder }]}>
          {notice && <Animated.View style={[styles.highlight, { opacity: fade, backgroundColor: tint, borderColor: accent }]} />}
          <Text size={toolbar ? 11 : 13} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85}
            style={styles.label} color={toolbar && !notice ? theme['c-750'] : accent}>{detail ?? label}</Text>
          {!toolbar && (busy
            ? <ActivityIndicator size={13} color={accent} />
            : <Icon name="chevron-right" rawSize={11} style={styles.arrow} color={accent} />)}
        </View>
      </SpringPressable>
      {sheet && (
        <GlassSheet title={t('play_quality_title')} onClose={close}>
          <Text style={styles.caption} size={13} color={theme['c-650']}>{t(sheet.online ? 'play_quality_scope' : 'play_quality_offline')}</Text>
          <ScrollView contentContainerStyle={styles.list} showsVerticalScrollIndicator={false}>
            {sheet.local && row(sheet.local)}
            {sheet.online && options.map(row)}
          </ScrollView>
        </GlassSheet>
      )}
    </>
  )
}

const styles = StyleSheet.create({
  toolSlot: { flex: 1 },
  tool: { alignItems: 'center', justifyContent: 'center', minHeight: 52, gap: 2 },
  button: { justifyContent: 'center', minHeight: 44, marginRight: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  compact: { paddingHorizontal: 7, height: 18, maxWidth: '100%' },
  expanded: { paddingHorizontal: 10, height: 30, maxWidth: 160 },
  highlight: { ...StyleSheet.absoluteFillObject, borderRadius: 16, borderWidth: StyleSheet.hairlineWidth },
  arrow: { transform: [{ rotate: '90deg' }] },
  label: { flexShrink: 1, fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: 0.2, includeFontPadding: false },
  caption: { marginHorizontal: 20, marginBottom: 10 },
  list: { paddingHorizontal: 10, paddingBottom: 18, gap: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 54, paddingHorizontal: 16, borderRadius: 16 },
  option: { flex: 1, fontWeight: '500' },
  optionActive: { fontWeight: '700' },
  check: { width: 22, alignItems: 'center' },
})
