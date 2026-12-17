import { useCallback, useRef } from 'react'
import { SelectionBack } from '@/components/OnlineList/MultipleModeBar'
import { StyleSheet, View } from 'react-native'
import BottomDock from '@/components/BottomDock'
import { homeTabId } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import commonState from '@/store/common/state'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useResponsive } from '@/utils/responsive'
import Search from '../Views/Search'
import Header, { ImmersiveTodayContext } from './Header'
import Main from './Main'

export { ImmersiveTodayContext }

export default () => {
  const { contentMaxWidth } = useResponsive()
  const canvas = [styles.canvas, { maxWidth: contentMaxWidth }]
  const selectionBack = useRef<(() => void) | null>(null)
  useBackHandler(useCallback(() => {
    const id = commonState.navActiveId
    if (Object.keys(commonState.componentIds).length != 1 || homeTabId(id) == id) return false
    setNavActiveId('nav_library')
    return true
  }, []))

  return (
    <View style={styles.page}>
      <SelectionBack.Provider value={selectionBack}>
        <BottomDock searchPage={<View style={canvas}><Search /></View>}>
          <View style={canvas}>
            <ImmersiveTodayContext.Provider value={true}>
              <Main />
            </ImmersiveTodayContext.Provider>
            <Header />
          </View>
        </BottomDock>
      </SelectionBack.Provider>
    </View>
  )
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  canvas: { flex: 1, width: '100%', alignSelf: 'center' },
})
