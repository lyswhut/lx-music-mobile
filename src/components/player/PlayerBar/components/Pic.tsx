import { StyleSheet } from 'react-native'
import { NAV_SHEAR_NATIVE_IDS } from '@/config/constant'
import Image from '@/components/common/Image'
import { useCallback } from 'react'
import { setLoadErrorPicUrl, setMusicInfo } from '@/core/player/playInfo'

const styles = StyleSheet.create({
  image: {
    width: 32,
    height: 32,
    borderRadius: 7,
  },
})

export default ({ pic }: Pick<LX.Player.MusicInfo, 'pic'>) => {
  const handleError = useCallback((url: string | number) => {
    setLoadErrorPicUrl(url as string)
    setMusicInfo({
      pic: null,
    })
  }, [])

  return <Image url={pic} nativeID={NAV_SHEAR_NATIVE_IDS.playDetail_pic} style={styles.image} onError={handleError} />
}
