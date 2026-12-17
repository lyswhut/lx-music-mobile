import { forwardRef } from 'react'
import { Platform, requireNativeComponent, ScrollView, type ScrollViewProps, View, type ViewProps } from 'react-native'

const Host = Platform.OS == 'android' ? requireNativeComponent<ViewProps>('LXHorizontalRail') : View

export default forwardRef<ScrollView, ScrollViewProps>((props, ref) => (
  <Host>
    <ScrollView {...props} ref={ref} horizontal showsHorizontalScrollIndicator={false} />
  </Host>
))
