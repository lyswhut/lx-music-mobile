import { useContext, useEffect, useMemo, useRef, useState } from 'react'
import { Animated, StyleSheet, View } from 'react-native'
import PagerView, { type PagerViewOnPageSelectedEvent } from 'react-native-pager-view'
import { HomeDockLayout } from '@/components/BottomDock'
import { HOME_TABS, homeTabId, type NAV_ID_Type } from '@/config/constant'
import { setNavActiveId } from '@/core/common'
import { useNavActiveId, useStatusbarHeight } from '@/store/common/hook'
import { useSettingValue } from '@/store/setting/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import commonState from '@/store/common/state'
import Today from '../Views/Today'
import Library from '../Views/Library'
import Statistics from '../Views/Statistics'
import Mylist from '../Views/Mylist'
import SongList from '../Views/SongList'
import Charts from '../Views/Charts'
import Setting from '../Views/Setting'
import { HEADER_HEIGHT, NESTED_HEADER_HEIGHT } from './Header'

const pages = {
  nav_today: Today,
  nav_library: Library,
  nav_love: Mylist,
  nav_stats: Statistics,
  nav_songlist: SongList,
  nav_top: Charts,
  nav_setting: Setting,
}
const order = HOME_TABS.map(tab => tab.id)
const pageIndex = (id: NAV_ID_Type) => {
  const tab = homeTabId(id)
  return tab == 'nav_search' ? 0 : order.indexOf(tab)
}

// The library owns its subpages. They never become extra swipe targets.
const Page = ({ id, preview }: { id: typeof HOME_TABS[number]['id'], preview: boolean }) => {
  const active = useNavActiveId()
  const statusBarHeight = useStatusbarHeight()
  const reduced = useReducedMotion()
  const visible = homeTabId(active) == id
  const [visited, setVisited] = useState(visible)
  useEffect(() => {
    if (visible) setVisited(true)
    else if (active == 'nav_setting') setVisited(false)
  }, [visible, active])
  const prevRoute = useRef<Exclude<NAV_ID_Type, 'nav_search'>>(visible && active != 'nav_search' ? active : id)
  const route = active == 'nav_search' ? prevRoute.current : visible ? active : id
  const subMotion = useRef(new Animated.Value(1)).current
  useEffect(() => {
    if (prevRoute.current == route) return
    const goingDeeper = prevRoute.current == 'nav_library' && route != 'nav_library'
    prevRoute.current = route
    if (reduced) {
      subMotion.setValue(1)
      return
    }
    subMotion.setValue(goingDeeper ? 0 : 0.35)
    Animated.spring(subMotion, {
      toValue: 1,
      stiffness: 420,
      damping: 32,
      mass: 0.7,
      overshootClamping: true,
      useNativeDriver: true,
    }).start()
  }, [reduced, route, subMotion])
  const screen = useMemo(() => {
    const Screen = pages[route]
    return <Screen />
  }, [route])
  if (!visited && !visible && !preview) return null
  return (
    <Animated.View
      style={[
        styles.pager,
        {
          paddingTop: id == 'nav_today' ? 0 : statusBarHeight + (route != id ? NESTED_HEADER_HEIGHT : HEADER_HEIGHT),
          opacity: subMotion.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
          transform: [{ translateY: subMotion.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }],
        },
      ]}
    >
      {screen}
    </Animated.View>
  )
}

export default () => {
  const pager = useRef<PagerView>(null)
  const rail = useContext(HomeDockLayout)?.Rail
  const searching = useNavActiveId() == 'nav_search'
  const index = useRef(pageIndex(commonState.navActiveId))
  const scrollEnabled = useSettingValue('common.homePageScroll')
  const reduced = useReducedMotion()
  const travel = useRef(new Animated.Value(0)).current
  const [preview, setPreview] = useState<number | null>(null)
  const panels = useMemo(() => order.map((id, i) => (
    <View collapsable={false} key={id}><Page id={id} preview={preview != null && Math.abs(i - preview) == 1} /></View>
  )), [preview])

  useEffect(() => {
    const select = (id: NAV_ID_Type) => {
      if (id == 'nav_search') return
      const next = pageIndex(id)
      const delta = next - index.current
      if (!delta) return
      index.current = next
      travel.setValue(0)
      if (!reduced && Math.abs(delta) == 1) {
        pager.current?.setPage(next)
        return
      }
      // A jump across tabs must not flash the intermediate pages.
      pager.current?.setPageWithoutAnimation(next)
      if (reduced) return
      travel.setValue(Math.sign(delta))
      Animated.spring(travel, {
        toValue: 0, stiffness: 460, damping: 35, mass: 0.68, overshootClamping: true, useNativeDriver: true,
      }).start()
    }
    global.state_event.on('navActiveIdUpdated', select)
    return () => { global.state_event.off('navActiveIdUpdated', select) }
  }, [reduced, travel])

  const onSelected = ({ nativeEvent }: PagerViewOnPageSelectedEvent) => {
    if (index.current == nativeEvent.position) return
    index.current = nativeEvent.position
    if (commonState.navActiveId != 'nav_search') setNavActiveId(order[index.current])
  }

  return (
    <Animated.View style={[styles.pager, {
      opacity: travel.interpolate({ inputRange: [-1, 0, 1], outputRange: [0.5, 1, 0.5] }),
      transform: [{ translateX: Animated.multiply(travel, 18) }],
    }]}>
      <PagerView
        ref={pager}
        style={styles.pager}
        initialPage={index.current}
        offscreenPageLimit={1}
        scrollEnabled={!rail && !searching && scrollEnabled}
        overScrollMode="never"
        onPageSelected={onSelected}
        onPageScrollStateChanged={({ nativeEvent }) => {
          global.lx.homePagerIdle = nativeEvent.pageScrollState == 'idle'
          if (global.lx.homePagerIdle) setPreview(null)
          else if (nativeEvent.pageScrollState == 'dragging') setPreview(index.current)
        }}
      >
        {panels}
      </PagerView>
    </Animated.View>
  )
}

const styles = StyleSheet.create({
  pager: { flex: 1 },
})
