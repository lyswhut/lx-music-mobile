import { useCallback, useEffect, useRef } from 'react'
import { Animated, ScrollView, StyleSheet, TouchableOpacity, View } from 'react-native'
import { useTheme } from '@/store/theme/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import Text from './Text'

export const TABS_HEIGHT = 52

const SelectedTab = () => {
  const theme = useTheme()
  const reduced = useReducedMotion()
  const scale = useRef(new Animated.Value(reduced ? 1 : 0.86)).current
  useEffect(() => {
    if (reduced) {
      scale.setValue(1)
      return
    }
    Animated.spring(scale, { toValue: 1, stiffness: 420, damping: 24, mass: 0.6, useNativeDriver: true }).start()
  }, [reduced, scale])
  return <Animated.View pointerEvents="none" style={[styles.pill, { backgroundColor: theme['c-primary'], transform: [{ scale }] }]} />
}

export default function FilterTabs<T extends string>({ items, value, onChange, compact = false }: {
  compact?: boolean
  items: ReadonlyArray<{ action: T, label: string }>
  value: T
  onChange: (value: T) => void
}) {
  const theme = useTheme()
  const reduced = useReducedMotion()
  const scroll = useRef<ScrollView>(null)
  const width = useRef(0)
  const centers = useRef<Partial<Record<T, number>>>({})
  const reveal = useCallback(() => {
    const center = centers.current[value]
    if (center != null) scroll.current?.scrollTo({ x: Math.max(0, center - width.current / 2), animated: !reduced })
  }, [value, reduced])
  useEffect(reveal, [reveal])

  return (
    <View style={[styles.tabs, compact && styles.compact, { borderColor: theme['c-150'] }]}>
      <ScrollView horizontal ref={scroll} showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
        onLayout={e => { width.current = e.nativeEvent.layout.width; reveal() }}
        onContentSizeChange={reveal} contentContainerStyle={[styles.tabRow, compact && styles.left]}>
        {items.map(({ action: id, label }) => {
          const selected = id == value
          return (
            <TouchableOpacity key={id} accessibilityRole="tab" accessibilityState={{ selected }}
              onLayout={e => {
                const { x, width } = e.nativeEvent.layout
                centers.current[id] = x + width / 2
              }}
              activeOpacity={0.68} style={styles.tabTarget} onPress={() => { if (!selected) onChange(id) }}>
              <View style={styles.tab}>
                {selected && <SelectedTab />}
                <Text numberOfLines={1} size={16} color={selected ? theme['c-content-background'] : theme['c-font']} style={styles.tabLabel}>
                  {label}
                </Text>
              </View>
            </TouchableOpacity>
          )
        })}
      </ScrollView>
    </View>
  )
}

const styles = StyleSheet.create({
  tabs: { height: TABS_HEIGHT, borderBottomWidth: StyleSheet.hairlineWidth },
  tabRow: { paddingHorizontal: 16, alignItems: 'center', justifyContent: 'space-between', gap: 2, flexGrow: 1 },
  compact: { height: 48, borderBottomWidth: 0 },
  left: { justifyContent: 'flex-start', gap: 6 },
  tabTarget: { minWidth: 48, minHeight: 44, justifyContent: 'center' },
  tab: { minHeight: 34, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' },
  pill: { ...StyleSheet.absoluteFillObject, borderRadius: 20 },
  tabLabel: { fontWeight: '700' },
})
