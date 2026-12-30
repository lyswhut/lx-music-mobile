import { useEffect, useState } from 'react'
import { StyleSheet } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import Image, { getSize } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { scaleSizeH } from '@/utils/pixelRatio'

const MAX_IMAGE_HEIGHT = scaleSizeH(260)


export default ({ url, maxWidth }: { url: string, maxWidth: number }) => {
  const [show, setShow] = useState(false)
  const [size, setSize] = useState<{ width: number, height: number }>()
  const { accent, surface, divider, radii } = useGlassColors()
  const t = useI18n()

  useEffect(() => {
    getSize(url, (width, height) => { setSize({ width, height }) })
  }, [url])

  if (!size || !maxWidth) return null
  const scale = Math.min(1, maxWidth / size.width, MAX_IMAGE_HEIGHT / size.height)
  const frame = {
    width: size.width * scale,
    height: size.height * scale,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: divider,
    borderRadius: radii.art,
  }
  if (show) return <Image url={url} style={frame} />
  return (
    <SpringPressable accessibilityRole="button" contentStyle={[styles.defaultPic, frame, { backgroundColor: surface }]}
      onPress={() => { setShow(true) }}>
      <Text size={13} color={accent}>{t('comment_show_image')}</Text>
    </SpringPressable>
  )
}

const styles = StyleSheet.create({
  defaultPic: {
    alignItems: 'center',
    justifyContent: 'center',
  },
})
