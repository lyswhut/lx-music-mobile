import { View } from 'react-native'
import { Icon } from '@/components/common/Icon'

export default ({ size, back = false, color }: { size: number, back?: boolean, color?: string }) => {
  const side = size * 0.6
  return (
    <View pointerEvents="none" style={{ flexDirection: 'row', transform: [{ scaleX: back ? -1 : 1 }] }}>
      <Icon name="play" rawSize={side} color={color} />
      <Icon name="play" rawSize={side} color={color} style={{ marginLeft: -size * 0.16 }} />
    </View>
  )
}
