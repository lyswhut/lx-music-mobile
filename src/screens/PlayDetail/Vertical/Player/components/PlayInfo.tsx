import { View } from 'react-native'
import Progress from '@/components/player/ProgressBar'
import Status from './Status'
import { useProgress } from '@/store/player/hook'
import { useTheme } from '@/store/theme/hook'
import { createStyle } from '@/utils/tools'
import { formatPlayTime2 } from '@/utils/common'
import Text from '@/components/common/Text'
import { useBufferProgress } from '@/plugins/player'

export default () => {
  const { nowPlayTime, progress, maxPlayTime } = useProgress()
  const buffered = useBufferProgress()
  const theme = useTheme()

  return (
    <>
      <Progress progress={progress} duration={maxPlayTime} buffered={buffered} />
      <View style={styles.info}>
        <Text size={12} style={styles.time} color={theme['c-700']}>{formatPlayTime2(nowPlayTime)}</Text>
        <View style={styles.status}>
          <Status />
        </View>
        <Text size={12} style={[styles.time, styles.remaining]} color={theme['c-700']}>−{formatPlayTime2(Math.max(0, maxPlayTime - nowPlayTime))}</Text>
      </View>
    </>
  )
}

const styles = createStyle({
  info: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  time: {
    minWidth: '19%',
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
  },
  remaining: { textAlign: 'right' },
  status: {
    flex: 1,
    paddingHorizontal: 10,
  },
})
