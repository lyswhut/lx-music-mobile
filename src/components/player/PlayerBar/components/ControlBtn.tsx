import { StyleSheet } from 'react-native'
import SkipIcon from '@/components/player/SkipIcon'
import SpringPressable from '@/components/common/SpringPressable'
import PlayButton from '@/components/player/PlayButton'
import { playNext, playPrev } from '@/core/player/player'
import { useI18n } from '@/lang'
import { useHorizontalMode } from '@/utils/hooks'

const handlePlayPrev = () => { void playPrev() }
const handlePlayNext = () => { void playNext() }

export default () => {
  const isHorizontalMode = useHorizontalMode()
  const t = useI18n()

  return (
    <>
      {isHorizontalMode ? (
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_prev')} scaleTo={0.86} contentStyle={styles.button} onPress={handlePlayPrev}>
          <SkipIcon size={24} back />
        </SpringPressable>
      ) : null}
      <PlayButton compact />
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('play_next')} scaleTo={0.86} contentStyle={styles.button} onPress={handlePlayNext}>
        <SkipIcon size={24} />
      </SpringPressable>
    </>
  )
}

const styles = StyleSheet.create({
  button: {
    width: 48,
    height: 48,
    borderRadius: 24,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
