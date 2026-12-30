import { forwardRef, useEffect, useImperativeHandle, useRef, useState, type Ref } from 'react'
import { Animated, Easing, FlatList, type FlatListProps, Pressable, StyleSheet, View } from 'react-native'
import Glass from '@/components/common/Glass'
import { dockWidth } from '@/components/BottomDock'
import { useTheme } from '@/store/theme/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

export interface SearchTipListProps<T> extends Pick<FlatListProps<T>, 'renderItem' | 'keyExtractor' | 'getItemLayout' | 'horizontal'> {
  onPressBg: () => void
  anchor?: 'bottom' | 'top'
  bottomInset?: number
}

export interface SearchTipListType<T> {
  setList: (list: T[]) => void
}

const Component = <T,>({ onPressBg, anchor, bottomInset, ...props }: SearchTipListProps<T>, ref: Ref<SearchTipListType<T>>) => {
  const theme = useTheme()
  const reduced = useReducedMotion()
  const progress = useRef(new Animated.Value(0)).current
  const [list, setList] = useState<T[]>([])
  const [visible, setVisible] = useState(false)
  useImperativeHandle(ref, () => ({
    setList(items) {
      if (items.length) setList(items)
      setVisible(items.length > 0)
    },
  }), [])

  useEffect(() => {
    const animation = Animated.timing(progress, {
      toValue: visible ? 1 : 0,
      duration: reduced ? 0 : visible ? 185 : 135,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    })
    animation.start(({ finished }) => { if (finished && !visible) setList([]) })
    return () => { animation.stop() }
  }, [visible, progress, reduced])

  if (!list.length) return null
  return (
    <Animated.View style={[styles.overlay, anchor == 'bottom' && styles.bottom, { opacity: progress, paddingBottom: bottomInset }]} pointerEvents={visible ? 'auto' : 'none'}>
      <Pressable style={styles.scrim} onPress={onPressBg} accessible={false} />
      <Animated.View style={[styles.container, anchor == 'bottom' && styles.docked, props.horizontal && styles.strip, {
        backgroundColor: anchor ? '#ffffff01' : theme['c-content-background'],
        transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [anchor == 'bottom' ? 14 : -10, 0] }) }],
      }]}>
        {anchor && <Glass radius={23} variant="sheet" live />}
        <View style={styles.clip}>
          <FlatList key={props.horizontal ? 'strip' : 'list'} keyboardShouldPersistTaps="always" showsHorizontalScrollIndicator={false} {...props} data={list} />
        </View>
      </Animated.View>
    </Animated.View>
  )
}

export default forwardRef(Component) as
  <T,>(p: SearchTipListProps<T> & { ref?: Ref<SearchTipListType<T>> }) => JSX.Element | null

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFillObject, zIndex: 10 },
  bottom: { justifyContent: 'flex-end' },
  docked: { ...dockWidth, marginHorizontal: 0, marginVertical: 6, maxHeight: '96%' },
  strip: { marginHorizontal: 18, marginVertical: 2, height: 44, maxHeight: '100%' },
  scrim: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(17,17,21,0.075)' },
  container: { maxHeight: '93%', marginHorizontal: 12, marginVertical: 8, borderRadius: 23, elevation: 4, shadowColor: '#47474f' },
  clip: { flexShrink: 1, borderRadius: 23, overflow: 'hidden' },
})
