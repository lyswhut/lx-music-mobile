import { Image } from 'react-native'
import BackgroundTimer from 'react-native-background-timer'
import { getLyricInfo, getMusicUrl, getPicPath } from '@/core/music'
import { hasDownload } from '@/core/music/offline'
import { getPreferredTrack, usesIkun } from '@/core/music/ikun'
import { getNextPlayMusicInfo, resetRandomNextMusicInfo } from '@/core/player/player'
import { checkUrl } from '@/utils/request'
import playerState from '@/store/player/state'
import settingState from '@/store/setting/state'
import { getPosition, isCached } from '@/plugins/player/utils'

export default () => {
  const prefetched = new Set<string>()
  let nextMusic: ReturnType<typeof getNextPlayMusicInfo> | null = null
  let progressTimer: number | null = null

  const invalidateNextMusic = () => {
    nextMusic = null
    scheduleProgressCheck()
  }

  const resetPreloadInfo = () => {
    invalidateNextMusic()
    prefetched.clear()
  }

  const preloadNextMusic = async() => {
    const request = getNextPlayMusicInfo()
    nextMusic = request
    const info = await request
    if (request !== nextMusic || !info) return

    const song = info.musicInfo
    if (prefetched.has(song.id)) return
    prefetched.add(song.id)

    void getLyricInfo({ musicInfo: song }).catch(err => { console.warn('Next track lyrics unavailable', err) })
    void getPicPath({ musicInfo: song }).then(async url => {
      if (url) await Image.prefetch(url)
    }).catch(err => { console.warn('Next track artwork unavailable', err) })

    if (hasDownload(song.id)) return
    const priority = usesIkun() && !('progress' in song) && song.source != 'local'
    const musicInfo = priority ? await getPreferredTrack(song) ?? song : song
    const url = await getMusicUrl({ musicInfo, allowToggleSource: !priority })
    if (!/^https?:\/\//i.test(url)) return
    const [cached, available] = await Promise.all([isCached(url), checkUrl(url).then(() => true).catch(() => false)])
    if (!cached && !available) {
      await getMusicUrl({ musicInfo, isRefresh: true, allowToggleSource: !priority })
    }
  }

  const handleConfigUpdated: typeof global.state_event.configUpdated = (keys) => {
    if (!keys.includes('player.togglePlayMethod')) return
    resetRandomNextMusicInfo()
    resetPreloadInfo()
  }

  const handlePlayProgressChanged = ({ nowPlayTime, maxPlayTime }: Pick<typeof playerState.progress, 'nowPlayTime' | 'maxPlayTime'>) => {
    if (nextMusic != null || nowPlayTime <= 0) return
    const nearEnd = maxPlayTime > 0 && maxPlayTime - nowPlayTime <= 20
    if (nowPlayTime < 5 && !nearEnd) return
    void preloadNextMusic().catch(err => { console.warn('Next track preload failed', err) })
  }

  // Progress events stop when the screen turns off. Check once at the threshold.
  const scheduleProgressCheck = () => {
    if (progressTimer != null) BackgroundTimer.clearTimeout(progressTimer)
    if (!playerState.isPlay || nextMusic != null) return
    const song = playerState.playMusicInfo.musicInfo
    const delay = Math.max(0, 5 - playerState.progress.nowPlayTime) / settingState.setting['player.playbackRate']
    progressTimer = BackgroundTimer.setTimeout(() => {
      progressTimer = null
      if (nextMusic != null) return
      void getPosition().then(nowPlayTime => {
        if (playerState.isPlay && song === playerState.playMusicInfo.musicInfo) {
          handlePlayProgressChanged({ nowPlayTime, maxPlayTime: playerState.progress.maxPlayTime })
        }
      }).catch(err => { console.warn('Unable to check preload position', err) })
    }, Math.ceil(delay * 1000) + 100)
  }

  global.app_event.on('musicToggled', resetPreloadInfo)
  global.app_event.on('myListMusicUpdate', (ids: string[]) => {
    const { playerListId } = playerState.playInfo
    if (playerListId && ids.includes(playerListId)) invalidateNextMusic()
  })
  global.state_event.on('playTempPlayListChanged', invalidateNextMusic)
  global.state_event.on('playStateChanged', scheduleProgressCheck)
  global.state_event.on('configUpdated', handleConfigUpdated)
  global.state_event.on('playProgressChanged', handlePlayProgressChanged)
}
