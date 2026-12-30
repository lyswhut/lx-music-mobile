import { useEffect, useMemo, useRef, useState } from 'react'
import { Animated, Easing, type FlatList, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, PanResponder } from 'react-native'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

export const rowHeight = 60

interface LiftedRow {
  from: number
  top: Animated.Value
  offset: Animated.Value
}

// Neighbours follow the drag continuously. Only the final drop uses a row index.
export const rowMotion = (drag: LiftedRow | null, index: number) => {
  if (!drag) return
  if (index == drag.from) return { opacity: 0 }
  const direction = Math.sign(index - drag.from)
  const center = (index - drag.from - direction / 2) * rowHeight
  const translateY = drag.offset.interpolate({
    inputRange: [center - 25, center + 25],
    outputRange: direction > 0 ? [0, -rowHeight] : [rowHeight, 0],
    extrapolate: 'clamp',
  })
  return { transform: [{ translateY }] }
}

export const useQueueDrag = (songs: LX.Music.MusicInfo[], move: (from: number, to: number) => void) => {
  const ref = useRef<FlatList<LX.Music.MusicInfo>>(null)
  const scroll = useRef(0)
  const viewport = useRef(0)
  const reduced = useReducedMotion()
  const [lifted, setLifted] = useState<LiftedRow | null>(null)

  const gesture = useMemo(() => {
    let handle = -1
    let drag: LiftedRow | null = null
    let startTop = 0
    let top = 0
    let frame = 0
    let previousTime = 0
    const last = (songs.length - 1) * rowHeight
    const cancel = () => {
      cancelAnimationFrame(frame)
      frame = 0
      handle = -1
      const row = drag
      drag = null
      if (row) {
        row.offset.stopAnimation()
        row.top.stopAnimation()
        setLifted(null)
      }
    }

    const update = () => {
      if (!drag) return
      const y = Math.max(0, Math.min(last, top + scroll.current))
      drag.top.setValue(y - scroll.current)
      drag.offset.setValue(y - drag.from * rowHeight)
    }

    // Keep the lifted row under the finger while the list scrolls beneath it.
    const autoScroll = (time: number) => {
      frame = 0
      if (!drag) return
      const edge = Math.min(58, viewport.current / 4)
      const center = top + rowHeight / 2
      const distance = Math.max(0, center - viewport.current + edge) - Math.max(0, edge - center)
      if (!distance) return
      const speed = Math.max(-1, Math.min(1, distance / edge))
      const next = scroll.current + Math.min(32, time - previousTime) * speed * 0.58
      previousTime = time
      const offset = Math.max(0, Math.min(last + rowHeight - viewport.current, next))
      if (offset == scroll.current) return
      scroll.current = offset
      ref.current?.scrollToOffset({ offset, animated: false })
      update()
      frame = requestAnimationFrame(autoScroll)
    }

    const drop = () => {
      cancelAnimationFrame(frame)
      frame = 0
      if (!drag) return
      const { from, top: lift, offset } = drag
      const to = Math.max(0, Math.min(songs.length - 1, Math.round((top + scroll.current) / rowHeight)))
      const finish = () => {
        if (from != to) move(from, to)
        cancel()
      }
      if (reduced) {
        finish()
        return
      }
      const snap = { duration: 125, easing: Easing.out(Easing.cubic), useNativeDriver: true }
      Animated.parallel([
        Animated.timing(lift, { ...snap, toValue: to * rowHeight - scroll.current }),
        Animated.timing(offset, { ...snap, toValue: (to - from) * rowHeight }),
      ]).start(({ finished }) => { if (finished) finish() })
    }

    // Claim the touch on the stable list container, not a virtualized cell
    // that can unmount when dragging a song through a long queue.
    const pan = PanResponder.create({
      onStartShouldSetPanResponder: () => handle >= 0 && !drag,
      onPanResponderGrant: () => {
        top = startTop = handle * rowHeight - scroll.current
        drag = { from: handle, top: new Animated.Value(top), offset: new Animated.Value(0) }
        handle = -1
        setLifted(drag)
      },
      onPanResponderMove: (_, { dy }) => {
        top = startTop + dy
        update()
        if (!frame) {
          previousTime = performance.now()
          frame = requestAnimationFrame(autoScroll)
        }
      },
      onPanResponderRelease: drop,
      onPanResponderTerminate: cancel,
      onPanResponderTerminationRequest: () => false,
    })
    return {
      handlers: pan.panHandlers,
      arm: (index: number) => {
        handle = index
        return false
      },
      cancel,
    }
  }, [songs, move, reduced])

  useEffect(() => gesture.cancel, [gesture])

  const onLayout = (event: LayoutChangeEvent) => { viewport.current = event.nativeEvent.layout.height }
  const onScroll = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!lifted) scroll.current = event.nativeEvent.contentOffset.y
  }
  return { ref, lifted, onLayout, onScroll, handlers: gesture.handlers, arm: gesture.arm }
}
