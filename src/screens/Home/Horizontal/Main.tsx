import { useLayoutEffect, useMemo, useRef } from 'react'
import { Animated, Easing } from 'react-native'
import { useNavActiveId } from '@/store/common/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import Search from '../Views/Search'
import Today from '../Views/Today'
import Statistics from '../Views/Statistics'
import Library from '../Views/Library'
import SongList from '../Views/SongList'
import Mylist from '../Views/Mylist'
import Charts from '../Views/Charts'
import Setting from '../Views/Setting'

const Main = () => {
  const id = useNavActiveId()
  const reduced = useReducedMotion()
  const appear = useRef(new Animated.Value(1)).current
  useLayoutEffect(() => {
    if (reduced) {
      appear.setValue(1)
      return
    }
    appear.setValue(0)
    const transition = Animated.timing(appear, {
      toValue: 1, duration: 240, easing: Easing.out(Easing.cubic), useNativeDriver: true,
    })
    transition.start()
    return () => { transition.stop() }
  }, [id, reduced, appear])

  const component = useMemo(() => {
    switch (id) {
      case 'nav_today': return <Today />
      case 'nav_library': return <Library />
      case 'nav_stats': return <Statistics />
      case 'nav_songlist': return <SongList />
      case 'nav_top': return <Charts />
      case 'nav_love': return <Mylist />
      case 'nav_setting': return <Setting />
      case 'nav_search': return <Search />
    }
  }, [id])

  return (
    <Animated.View style={{
      flex: 1,
      opacity: appear,
      transform: [{ translateY: appear.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) }],
    }}>
      {component}
    </Animated.View>
  )
}


export default Main

