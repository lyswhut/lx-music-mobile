import '@/components/common/HorizontalRail'
import { createElement, useEffect, useMemo, useRef, useState } from 'react'
import { useLayout } from '@/utils/hooks'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import { Animated, Easing, Platform, StyleSheet, useAnimatedValue, View, type ViewProps } from 'react-native'
import { type ListInfoItem } from '@/store/songlist/state'
import { useTheme } from '@/store/theme/hook'
import Card from './Card'

const gap = 16
const dotWidth = 5
const pillWidth = 28
const shift = (pillWidth - dotWidth) / 2
// HorizontalRail registers this Android gesture host. The FlatList provides its own scroll view.
const railHost = Platform.OS == 'android' ? 'LXHorizontalRail' : View
const Separator = () => <View style={styles.separator} />

export default ({ items, active }: { items: ListInfoItem[], active: boolean }) => {
  const { width: available, onLayout } = useLayout()
  const { isWide, gutter } = useResponsive()
  const theme = useTheme()
  const span = available - gutter * 2
  const intervals = items.length - 1
  const wideWidth = Math.max(240, Math.min(380, Math.round((available - gutter - 2 * gap) / 2.3)))
  const cardWidth = !intervals ? span : isWide ? wideWidth : Math.round(available * 0.8)
  // Spread the focus stops over the actual travel, so the last card ends at the gutter.
  const travel = items.length * cardWidth + intervals * gap - span
  const step = !available || !intervals ? 0 : isWide ? Math.max(0, travel / intervals) : cardWidth + gap
  const bleed = { marginHorizontal: -gutter }
  const rail = useRef<Animated.FlatList<ListInfoItem>>(null)
  const scrollX = useAnimatedValue(0)
  const progress = useAnimatedValue(0)
  const positions = useMemo(() => Array.from({ length: step ? items.length : 0 }, (_, i) => scrollX.interpolate({
    inputRange: [(i - 1) * step, (i + 1) * step], outputRange: [-1, 1], extrapolate: 'clamp',
  })), [items.length, scrollX, step])
  const first = items[0]?.id
  const [current, setCurrent] = useState(0)
  const reduced = useReducedMotion()
  const [dragging, setDragging] = useState(false)

  useEffect(() => {
    setCurrent(0)
    scrollX.setValue(0)
    rail.current?.scrollToOffset({ offset: 0, animated: false })
  }, [step, items.length, first, scrollX])

  useEffect(() => {
    progress.setValue(reduced ? 1 : 0)
    if (!active || !step || reduced || dragging) return
    const advance = Animated.timing(progress, {
      toValue: 1, duration: 7500, easing: Easing.linear, isInteraction: false, useNativeDriver: true,
    })
    advance.start(({ finished }) => {
      if (!finished) return
      const next = (current + 1) % items.length
      setCurrent(next)
      rail.current?.scrollToOffset({ offset: next * step, animated: true })
    })
    return () => { advance.stop() }
  }, [first, items.length, active, dragging, reduced, step, current, progress])

  if (!available) return <View style={bleed} onLayout={onLayout} />
  if (!step) {
    return (
      <View style={[bleed, styles.still]} onLayout={onLayout}>
        {items.map(item => <Card key={item.id} item={item} width={cardWidth} />)}
      </View>
    )
  }
  const fillX = progress.interpolate({ inputRange: [0, 1], outputRange: [dotWidth - pillWidth, 0] })
  return (
    <View style={bleed} onLayout={onLayout}>
      {createElement<ViewProps>(railHost, null,
        <Animated.FlatList
          horizontal
          ref={rail}
          data={items}
          keyExtractor={item => item.id}
          renderItem={({ item, index }) => <Card item={item} width={cardWidth} position={reduced ? undefined : positions[index]} />}
          ItemSeparatorComponent={Separator}
          contentContainerStyle={[styles.rail, { paddingHorizontal: isWide ? gutter : (available - cardWidth) / 2 }]}
          showsHorizontalScrollIndicator={false}
          snapToInterval={step}
          decelerationRate="fast"
          disableIntervalMomentum
          scrollEventThrottle={16}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: true })}
          onScrollBeginDrag={() => { setDragging(true) }}
          onScrollEndDrag={() => { setDragging(false) }}
          onMomentumScrollEnd={event => {
            const next = Math.max(0, Math.min(items.length - 1, Math.round(event.nativeEvent.contentOffset.x / step)))
            setCurrent(next)
          }}
        />,
      )}
      {items.length > 1 && (
        <View style={styles.dots}>
          {items.map((item, i) => {
            if (reduced) {
              return <View key={item.id} style={[styles.dot, {
                width: i == current ? pillWidth : dotWidth, backgroundColor: i == current ? theme['c-primary'] : theme['c-300'],
              }]} />
            }
            const position = positions[i]
            const focus = position.interpolate({ inputRange: [-1, 0, 1], outputRange: [0, 1, 0] })
            return (
              <Animated.View key={item.id} style={[styles.dot, {
                transform: [{ translateX: position.interpolate({ inputRange: [-1, 1], outputRange: [shift, -shift] }) }],
              }]}>
                <Animated.View style={[styles.dot, { position: 'absolute', backgroundColor: theme['c-300'], opacity: Animated.subtract(1, focus) }]} />
                <Animated.View style={[styles.pill, {
                  backgroundColor: theme['c-primary-alpha-700'],
                  opacity: focus,
                  transform: [{ scaleX: focus.interpolate({ inputRange: [0, 1], outputRange: [dotWidth / pillWidth, 1] }) }],
                }]}>
                  <Animated.View style={[styles.pill, { backgroundColor: theme['c-primary'], transform: [{ translateX: fillX }] }]} />
                </Animated.View>
              </Animated.View>
            )
          })}
        </View>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  still: { flexDirection: 'row', justifyContent: 'center', gap, paddingVertical: 4 },
  rail: { paddingVertical: 6 },
  separator: { width: gap },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 7, marginTop: 10 },
  dot: { width: dotWidth, height: dotWidth, borderRadius: 3, alignItems: 'center' },
  pill: { width: pillWidth, height: dotWidth, borderRadius: 3, overflow: 'hidden' },
})
