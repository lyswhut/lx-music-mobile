import { useState } from 'react'
import { startTrackRadio } from '@/core/music/autoplay'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { getRandom } from '@/utils/common'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { playCollection } from '../TrackCollection'

export interface Radio {
  /** There is something to play, or something already playing. */
  visible: boolean
  playing: boolean
  starting: boolean
  title: string
  status: string
  open: () => void
}

// One radio state for every entry point, so the header and the compact bar never disagree.
export default (tracks: LX.Music.MusicInfo[], connected: boolean): Radio => {
  const t = useI18n()
  const reduced = useReducedMotion()
  const current = usePlayerMusicInfo()
  const playing = useIsPlay() && !!current.id
  const [starting, setStarting] = useState(false)
  const visible = playing || tracks.length > 0
  const title = t('home_radio_title')
  const status = playing ? `${t('play_detail_playing')} ${current.name}` : starting ? t('loading') : t('home_radio_discover')

  const open = () => {
    haptic.tick()
    if (playing) {
      navigations.showPlayDetailScreen(reduced)
      return
    }
    if (starting || !tracks.length) return
    const index = getRandom(0, tracks.length)
    if (!connected) {
      playCollection('offline', tracks, index, t('music_saved'))
      return
    }
    setStarting(true)
    void startTrackRadio(tracks[index]).finally(() => { setStarting(false) })
  }
  return { visible, playing, starting, title, status, open }
}
