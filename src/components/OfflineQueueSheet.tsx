import { useMemo, useState } from 'react'
import { ActivityIndicator, FlatList, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import AppIcon from '@/components/common/AppIcon'
import Badge from '@/components/common/Badge'
import Glass from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { clearFailedOffline, enqueueOfflineBatch, retryFailedOffline, useOfflineQueue } from '@/core/music/offline'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { haptic } from '@/utils/haptics'
import { useNetworkState } from '@/utils/network'
import { toast } from '@/utils/tools'

type Song = LX.Music.MusicInfoOnline

const WifiNotice = () => {
  const { connected, isWifi } = useNetworkState()
  const theme = useTheme()
  const t = useI18n()
  if (connected && isWifi) return null
  return (
    <View style={[styles.line, styles.notice, { backgroundColor: theme['c-primary-alpha-900'] }]}>
      <AppIcon name="wifi" size={18} color={theme['c-primary']} />
      <Text size={13} color={theme['c-750']} style={styles.label}>{t('download_wifi_only_tip')}</Text>
    </View>
  )
}

const OfflineQueueSheet = ({ onClose }: { onClose: () => void }) => {
  const t = useI18n()
  const theme = useTheme()
  const accent = theme['c-primary']
  const wifiOnly = useSettingValue('download.wifiOnly')
  const { active, pending, failed, completed, total, progress, activeProgress, failedReasons } = useOfflineQueue()
  const items = useMemo(() => [...active, ...pending, ...failed], [active, pending, failed])
  const running = active.length + pending.length
  const status = running
    ? t('offline_queue_running', { done: completed, total })
    : total ? `${t('music_saved')} · ${completed}/${total}` : t('offline_queue_empty')
  return (
    <GlassSheet title={t('offline_queue_title')} onClose={onClose}>
      <View style={styles.summary}>
        {wifiOnly && <WifiNotice />}
        <View style={styles.line}>
          <Text size={15} style={styles.label}>{status}</Text>
          {total > 0 && <Text size={14} color={accent} style={styles.percent}>{progress}%</Text>}
        </View>
        {total > 0 && (
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: progress }}
            style={[styles.rail, { backgroundColor: theme['c-150'] }]}>
            <View style={[styles.rail, { backgroundColor: accent, width: `${progress}%` }]} />
          </View>
        )}
        {failed.length > 0 && (
          <View style={styles.line}>
            <Text size={14} style={styles.label}>{t('offline_queue_failed', { count: failed.length })}</Text>
            <SpringPressable accessibilityRole="button" contentStyle={[styles.retry, { backgroundColor: theme['c-primary-alpha-900'] }]}
              onPress={() => {
                haptic.tick()
                retryFailedOffline()
              }}>
              <MaterialIcons name="refresh" size={18} color={accent} />
              <Text color={accent} size={14} style={styles.bold}>{t('offline_queue_retry')}</Text>
            </SpringPressable>
            <SpringPressable accessibilityRole="button" accessibilityLabel={t('delete') + ' ' + t('offline_queue_failed', { count: failed.length })}
              hitSlop={4} contentStyle={styles.clear} onPress={clearFailedOffline}>
              <MaterialIcons name="cleaning-services" size={22} color={theme['c-700']} />
            </SpringPressable>
          </View>
        )}
      </View>
      <FlatList data={items} keyExtractor={item => item.id} style={styles.list}
        renderItem={({ item, index }) => (
          <View style={[styles.song, { borderTopColor: theme['c-150'] }]}>
            {index < active.length
              ? <ActivityIndicator size="small" color={accent} />
              : <MaterialIcons name={index < running ? 'autorenew' : 'block'} size={20} color={index < running ? theme['c-500'] : accent} />}
            <View style={styles.info}>
              <Text size={15} numberOfLines={1} style={styles.bold}>{item.name}</Text>
              <Text size={13} numberOfLines={1} color={theme['c-650']}>{item.singer}</Text>
            </View>
            {index < active.length && (
              <View style={styles.trackProgress} accessibilityRole="progressbar" accessibilityLabel={item.name}
                accessibilityValue={{ min: 0, max: 100, now: activeProgress[item.id] }}>
                <Text size={13} color={accent} style={styles.percent}>{activeProgress[item.id]}%</Text>
                <View style={[styles.trackRail, { backgroundColor: theme['c-150'] }]}>
                  <View style={[styles.trackRail, { backgroundColor: accent, width: `${activeProgress[item.id]}%` }]} />
                </View>
              </View>
            )}
            {index >= running && <Badge type="secondary">{t(`offline_fail_${failedReasons[item.id]}`)}</Badge>}
          </View>
        )} />
    </GlassSheet>
  )
}

export default OfflineQueueSheet

interface ButtonProps {
  songs?: Song[]
  loadAll?: () => Promise<Song[]>
  disabled?: boolean
}

// The downloaded library only needs a way back to the running queue.
export const OfflineAllButton = ({ songs, loadAll, disabled = false }: ButtonProps) => {
  const theme = useTheme()
  const t = useI18n()
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const [batch, setBatch] = useState<Set<string>>()
  const { active, pending, failed } = useOfflineQueue()
  const count = active.length + pending.length + failed.length
  const showQueue = useMemo(() => {
    if (!songs) return true
    if (!batch) return false
    const contains = (song: Song) => batch.has(song.id)
    return active.some(contains) || pending.some(contains) || failed.some(contains)
  }, [songs, batch, active, pending, failed])

  const start = async() => {
    haptic.tick()
    if (songs && !showQueue) {
      setLoading(true)
      try {
        const tracks = loadAll ? await loadAll() : songs
        setBatch(new Set(tracks.map(song => song.id)))
        void enqueueOfflineBatch(tracks)
      } catch {
        toast(t('load_failed'))
        return
      } finally {
        setLoading(false)
      }
    }
    setOpen(true)
  }

  if (!songs && !count && !open) return null
  return (
    <>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t(showQueue ? 'offline_queue_title' : 'offline_download_all')}
        disabled={disabled || loading} contentStyle={styles.button} scaleTo={0.9} onPress={start}>
        <Glass variant="chip" radius={23} />
        {loading
          ? <ActivityIndicator color={theme['c-primary']} size="small" />
          : <MaterialIcons name="file-download" size={23} color={disabled ? theme['c-450'] : theme['c-primary']} />}
        {showQueue && count > 0 && <View style={[styles.badge, { backgroundColor: theme['c-primary'] }]}>
          <Text size={10} color={theme.isDark ? '#111' : '#fff'} style={styles.bold}>{count}</Text>
        </View>}
      </SpringPressable>
      {open && <OfflineQueueSheet onClose={() => { setOpen(false) }} />}
    </>
  )
}

const styles = StyleSheet.create({
  button: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', right: -3, top: -2, borderRadius: 10, minWidth: 18, height: 18, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  summary: { marginHorizontal: 20, gap: 12, paddingBottom: 16 },
  notice: { paddingHorizontal: 12, paddingVertical: 9, borderRadius: 12 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: { flex: 1, fontWeight: '600' },
  percent: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  rail: { height: 6, borderRadius: 3 },
  trackProgress: { minWidth: 72, alignItems: 'flex-end', gap: 4 },
  trackRail: { height: 3, borderRadius: 2, alignSelf: 'stretch' },
  retry: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 12, minHeight: 38, borderRadius: 19 },
  clear: { width: 36, height: 38, alignItems: 'center', justifyContent: 'center' },
  list: { flexShrink: 1, paddingHorizontal: 20, marginBottom: 10 },
  song: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60, borderTopWidth: StyleSheet.hairlineWidth },
  info: { flex: 1, gap: 2 },
  bold: { fontWeight: '600' },
})
