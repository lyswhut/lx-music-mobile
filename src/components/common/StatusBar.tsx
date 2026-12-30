import { useEffect } from 'react'
import { Platform, StatusBar as RNStatusBar, type StatusBarStyle } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { getStatusBarStyle } from '@/navigation/utils'
import commonState from '@/store/common/state'
import { useTheme } from '@/store/theme/hook'
import { getSafeAreaInsetsSync } from '@/utils/nativeModules/utils'

// iOS delegates status bar appearance to the navigation controller.
const setIOSBarStyle = (style: StatusBarStyle) => {
  for (const componentId of Object.values(commonState.componentIds)) {
    Navigation.mergeOptions(componentId, { statusBar: { style: getStatusBarStyle(style == 'light-content') } })
  }
}

const IOSStatusBar = ({ componentId }: { componentId?: string }) => {
  const { isDark } = useTheme()
  useEffect(() => {
    // Artist/album screens have their own IDs outside commonState.componentIds.
    if (componentId) Navigation.mergeOptions(componentId, { statusBar: { style: getStatusBarStyle(isDark) } })
  }, [componentId, isDark])
  return null
}

const AndroidStatusBar = () => {
  const theme = useTheme()
  const statusBarStyle = theme.isDark ? 'light-content' : 'dark-content'
  return <RNStatusBar backgroundColor="rgba(0,0,0,0)" barStyle={statusBarStyle} translucent={true} />
}

export default Object.assign(Platform.OS == 'ios' ? IOSStatusBar : AndroidStatusBar, {
  currentHeight: Platform.OS == 'ios' ? getSafeAreaInsetsSync().top : RNStatusBar.currentHeight ?? 0,
  setBarStyle: Platform.OS == 'ios' ? setIOSBarStyle : RNStatusBar.setBarStyle,
})
