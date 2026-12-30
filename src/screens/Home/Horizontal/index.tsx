import { useRef } from 'react'
import { SelectionBack } from '@/components/OnlineList/MultipleModeBar'
import { View } from 'react-native'
import { useKeyboard } from '@/utils/hooks'
import { useNavActiveId } from '@/store/common/hook'
import { Backdrop } from '@/components/common/Glass'
import Aside from './Aside'
import PlayerBar from '@/components/player/PlayerBar'
import StatusBar from '@/components/common/StatusBar'
import Header from './Header'
import Main from './Main'
import { createStyle } from '@/utils/tools'

const styles = createStyle({
  container: {
    flex: 1,
    flexDirection: 'row',
  },
  content: {
    flex: 1,
    overflow: 'hidden',
  },
  backdrop: {
    flex: 1,
  },
  dock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 6,
    zIndex: 4,
  },
})

export default () => {
  const headerBack = useRef<(() => void) | null>(null)
  const { keyboardShown } = useKeyboard()
  const search = useNavActiveId() == 'nav_search'
  return (
    <>
      <StatusBar />
      <View style={styles.container}>
        <Aside />
        <View style={styles.content}>
          <Backdrop style={styles.backdrop}>
            <SelectionBack.Provider value={headerBack}>
              <Header />
              <Main />
            </SelectionBack.Provider>
          </Backdrop>
          {!(keyboardShown && search) && (
            <View pointerEvents="box-none" style={styles.dock}>
              <PlayerBar isHome live />
            </View>
          )}
        </View>
      </View>
    </>
  )
}
