import { memo, type ComponentProps } from 'react'
import { type StyleProp, type TextStyle } from 'react-native'
import { createIconSet } from 'react-native-vector-icons'
import glyphMap from '@/resources/fonts/yuyin-glyphs.json'
import { useTheme } from '@/store/theme/hook'

const YuyinIcon = createIconSet(glyphMap, 'YuyinIcons', 'YuyinIcons.ttf')

export type AppIconName = keyof typeof glyphMap
export const isAppIconName = (name: string): name is AppIconName => YuyinIcon.hasIcon(name)

interface Props extends Omit<ComponentProps<typeof YuyinIcon>, 'name' | 'style'> {
  name: AppIconName
  filled?: boolean
  style?: StyleProp<TextStyle>
}

export default memo(({ name, filled, size = 24, color, style, ...props }: Props) => {
  const theme = useTheme()
  const variant = `${name}-filled`
  return (
    <YuyinIcon
      {...props}
      name={filled && isAppIconName(variant) ? variant : name}
      size={size}
      color={color ?? theme['c-font']}
      style={style as ComponentProps<typeof YuyinIcon>['style']}
    />
  )
})
