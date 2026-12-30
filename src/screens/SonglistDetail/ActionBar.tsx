import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import OfflineQueueSheet from '@/components/OfflineQueueSheet'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { downloadSongs } from '@/core/music/offline'
import { getListDetailAll } from '@/core/songlist'
import { useI18n } from '@/lang'
import songlistState from '@/store/songlist/state'
import { haptic } from '@/utils/haptics'
import { toast } from '@/utils/tools'
import { handleCollect, handlePlay } from './listAction'
import { useListInfo } from './state'

const BUTTON_HEIGHT = 48
const RADIUS = BUTTON_HEIGHT / 2

export const usePlaylistPlayback = () => {
  const t = useI18n()
  const { id, source, name } = useListInfo()
  const [shuffling, setShuffling] = useState(false)
  const detail = songlistState.listDetailInfo
  const disabled = detail.id != id || detail.source != source || !detail.list.length

  const play = async(start?: 'shuffle') => {
    haptic.tick()
    if (start == 'shuffle') {
      setShuffling(true)
      updateSetting({ 'player.togglePlayMethod': MUSIC_TOGGLE_MODE.random })
    }
    try {
      await handlePlay(id, source, detail.info.name ?? name, detail.list, start)
    } catch {
      toast(t('load_failed'))
    } finally {
      if (start == 'shuffle') setShuffling(false)
    }
  }
  return { disabled, shuffling, play }
}

export default ({ disabled, shuffling, play }: ReturnType<typeof usePlaylistPlayback>) => {
  const { accent, primaryText, surface, divider } = useGlassColors()
  const t = useI18n()
  const { id, source, name } = useListInfo()
  const detail = songlistState.listDetailInfo
  const [offlineStatus, setOfflineStatus] = useState<'idle' | 'loading' | 'downloading'>('idle')
  const [showQueue, setShowQueue] = useState(false)
  const collect = () => {
    void handleCollect(id, source, detail.info.name ?? name).catch(() => { toast(t('load_failed')) })
  }
  const download = async() => {
    haptic.tick()
    if (offlineStatus == 'downloading') {
      setShowQueue(true)
      return
    }
    setOfflineStatus('loading')
    try {
      const list = detail.page < detail.maxPage ? await getListDetailAll(source, id) : detail.list
      if (!list.length) {
        toast(t('load_failed'))
        return
      }
      const task = downloadSongs(list)
      setOfflineStatus('downloading')
      setShowQueue(true)
      toast(t('songlist_offline_started', { count: list.length }))
      await task
    } catch {
      toast(t('load_failed'))
    } finally {
      setOfflineStatus('idle')
    }
  }

  return (
    <View style={[styles.actions, disabled && styles.disabled]}>
      <SpringPressable
        onPress={() => { void play() }}
        disabled={disabled || shuffling}
        scaleTo={0.94}
        activeOpacity={0.92}
        style={styles.expand}
        contentStyle={[styles.pill, styles.play, { backgroundColor: accent, shadowColor: accent }]}
        accessibilityRole="button"
        accessibilityLabel={t('play_all')}
      >
        <AppIcon name="play" filled color={primaryText} size={19} style={styles.icon} />
        <Text color={primaryText} numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{t('play_all')}</Text>
      </SpringPressable>
      <SpringPressable
        onPress={() => { void play('shuffle') }}
        disabled={disabled || shuffling}
        scaleTo={0.94}
        activeOpacity={0.92}
        style={styles.expand}
        contentStyle={[styles.pill, { backgroundColor: surface, borderColor: divider }]}
        accessibilityRole="button"
        accessibilityLabel={t('play_shuffle')}
      >
        <Glass radius={RADIUS} variant="chip" />
        {shuffling
          ? <ActivityIndicator size="small" color={accent} />
          : <AppIcon name="shuffle" color={accent} size={19} style={styles.icon} />}
        <Text color={accent} numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{t('play_shuffle')}</Text>
      </SpringPressable>
      <SpringPressable
        onPress={collect}
        disabled={disabled}
        scaleTo={0.9}
        contentStyle={styles.circle}
        accessibilityLabel={t('collect_songlist')}
        accessibilityRole="button"
      >
        <Glass radius={RADIUS} variant="chip" />
        <AppIcon name="heart" size={21} color={accent} style={styles.icon} />
      </SpringPressable>
      <SpringPressable
        onPress={download}
        disabled={disabled || offlineStatus == 'loading'}
        scaleTo={0.9}
        contentStyle={styles.circle}
        accessibilityLabel={t(offlineStatus == 'downloading' ? 'offline_queue_title' : 'offline_download_all')}
        accessibilityRole="button"
      >
        <Glass radius={RADIUS} variant="chip" />
        {offlineStatus == 'idle'
          ? <AppIcon name="download" size={21} color={accent} style={styles.icon} />
          : <ActivityIndicator size="small" color={accent} />}
      </SpringPressable>
      {showQueue && <OfflineQueueSheet onClose={() => { setShowQueue(false) }} />}
    </View>
  )
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  disabled: { opacity: 0.55 },
  expand: { flex: 1 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: BUTTON_HEIGHT,
    borderRadius: RADIUS,
    borderWidth: 0.75,
    paddingHorizontal: 6,
  },
  play: {
    borderColor: 'rgba(255,255,255,0.20)',
    borderTopColor: 'rgba(255,255,255,0.52)',
    elevation: 6,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.32,
    shadowRadius: 9,
  },
  icon: { includeFontPadding: false },
  label: { fontWeight: '700', flexShrink: 1, includeFontPadding: false },
  circle: {
    width: BUTTON_HEIGHT,
    height: BUTTON_HEIGHT,
    borderRadius: RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
})
