import { createStyle } from '@/utils/tools'
import { View } from 'react-native'
import PlayModeBtn from './PlayModeBtn'
import MusicAddBtn from './MusicAddBtn'
import Btn from './Btn'
import { usePlayMusicInfo } from '@/store/player/hook'
import { downloadSong } from '@/core/music/offline'
import TimeoutExitBtn from './TimeoutExitBtn'

export default () => {
  const { musicInfo } = usePlayMusicInfo()
  return (
    <View style={styles.container}>
      <TimeoutExitBtn />
      <MusicAddBtn />
      {musicInfo && !('progress' in musicInfo) && musicInfo.source != 'local' &&
        <Btn icon="download-2" onPress={() => { downloadSong(musicInfo) }} />}
      <PlayModeBtn />
    </View>
  )
}


const styles = createStyle({
  container: {
    flexShrink: 0,
    flexGrow: 0,
    flexDirection: 'column',
    alignItems: 'center',
    // backgroundColor: 'rgba(0,0,0,0.1)',
    justifyContent: 'center',
    position: 'absolute',
    height: '100%',
    left: 0,
    gap: 16,
    zIndex: 1,
  },
})
