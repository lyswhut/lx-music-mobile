import { useCallback, useState } from 'react'
import { View, StyleSheet } from 'react-native'
import Progress, { ProgressPlain } from '@/components/player/Progress'
import { useProgress } from '@/store/player/hook'
import { COMPONENT_IDS } from '@/config/constant'
import { usePageVisible } from '@/store/common/hook'
import { useBufferProgress } from '@/plugins/player'
import { useSettingValue } from '@/store/setting/hook'

export default ({ isHome }: { isHome: boolean }) => {
  const [autoUpdate, setAutoUpdate] = useState(true)
  const [seeking, setSeeking] = useState(false)
  const { progress, maxPlayTime } = useProgress(autoUpdate)
  const buffered = useBufferProgress()
  const ProgressTrack = useSettingValue('common.allowProgressBarSeek') ? Progress : ProgressPlain

  usePageVisible([COMPONENT_IDS.home], useCallback((visible) => {
    if (isHome) setAutoUpdate(visible)
  }, [isHome]))

  return (
    <View style={[styles.progress, { opacity: seeking ? 1 : 0 }]} onTouchStart={() => { setSeeking(true) }}
      onTouchEnd={() => { setSeeking(false) }} onTouchCancel={() => { setSeeking(false) }}>
      <ProgressTrack progress={progress} duration={maxPlayTime} buffered={buffered} paddingTop={6} />
    </View>
  )
}

const styles = StyleSheet.create({
  progress: {
    position: 'absolute',
    left: 44,
    right: 6,
    bottom: 1,
    height: 8,
    overflow: 'hidden',
    borderRadius: 2,
  },
})
