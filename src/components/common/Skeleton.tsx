import { memo, useEffect, useState } from 'react'
import { Animated, Easing, Image, StyleSheet, useAnimatedValue, View, type StyleProp, type ViewStyle } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useTheme } from '@/store/theme/hook'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'

const Shimmer = ({ size, dark }: { size: number, dark: boolean }) => {
  const sweep = useAnimatedValue(0)

  useEffect(() => {
    const loop = Animated.loop(Animated.timing(sweep, {
      toValue: 1,
      duration: 1550,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: true,
    }))
    loop.start()
    return () => { loop.stop() }
  }, [sweep])

  const translateX = sweep.interpolate({ inputRange: [0, 1], outputRange: [-size, size] })
  const width = size * 1.25
  const height = size * 0.6
  return (
    <Animated.View pointerEvents="none" style={[styles.band, {
      width,
      height,
      marginLeft: -width / 2,
      marginTop: -height / 2,
      opacity: dark ? 0.1 : 0.52,
      transform: [{ translateX }, { rotate: '105deg' }],
    }]}>
      <Image source={cardFadeImage} resizeMode="stretch" style={styles.fade} />
      <Image source={cardFadeImage} resizeMode="stretch" style={[styles.fade, styles.mirror]} />
    </Animated.View>
  )
}

export const Skeleton = memo(({ style }: { style?: StyleProp<ViewStyle> }) => {
  const { isDark } = useTheme()
  const reduced = useReducedMotion()
  const [size, setSize] = useState(0)

  return (
    <View
      onLayout={({ nativeEvent: { layout } }) => { setSize(Math.max(layout.width, layout.height)) }}
      style={[
        styles.base,
        { backgroundColor: isDark ? 'rgba(255,255,255,0.09)' : 'rgba(118,118,128,0.12)' },
        style,
      ]}
    >
      {!reduced && size > 0 && <Shimmer size={size} dark={isDark} />}
    </View>
  )
})

export const FeaturedSkeleton = memo(() => (
  <View style={styles.featuredWrap}>
    <Skeleton style={styles.featuredCard} />
  </View>
))

export const DailySkeleton = memo(() => (
  <View style={styles.dailyWrap}>
    <Skeleton style={styles.dailyCard} />
  </View>
))

export const ChartSkeleton = memo(() => (
  <View style={styles.chartWrap}>
    <View style={styles.pills}>
      <Skeleton style={styles.pill} />
      <Skeleton style={styles.pill} />
      <Skeleton style={styles.pill} />
      <Skeleton style={styles.pill} />
    </View>
    <Skeleton style={styles.chartHero} />
    <View style={styles.rows}>
      {[0, 1, 2, 3, 4].map(key => (
        <View key={key} style={styles.row}>
          <Skeleton style={styles.thumb} />
          <View style={styles.lines}>
            <Skeleton style={styles.linePrimary} />
            <Skeleton style={styles.lineSecondary} />
          </View>
        </View>
      ))}
    </View>
  </View>
))

const styles = StyleSheet.create({
  base: { borderRadius: 12, overflow: 'hidden' },
  band: { position: 'absolute', left: '50%', top: '50%' },
  fade: { flex: 1, width: '100%', tintColor: '#fff' },
  mirror: { transform: [{ scaleY: -1 }] },
  featuredWrap: { paddingHorizontal: 20, paddingVertical: 4 },
  featuredCard: { width: '100%', aspectRatio: 1.85, borderRadius: 22 },
  dailyWrap: { paddingHorizontal: 20, marginTop: 18 },
  dailyCard: { width: '100%', height: 112, borderRadius: 22 },
  chartWrap: { paddingHorizontal: 20, paddingTop: 6, gap: 16 },
  pills: { flexDirection: 'row', gap: 10 },
  pill: { width: 72, height: 34, borderRadius: 17 },
  chartHero: { width: '100%', aspectRatio: 1.85, maxHeight: 214, borderRadius: 22 },
  rows: { gap: 14, marginTop: 6 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  thumb: { width: 48, height: 48, borderRadius: 10 },
  lines: { flex: 1, gap: 8 },
  linePrimary: { width: '62%', height: 15, borderRadius: 7 },
  lineSecondary: { width: '38%', height: 12, borderRadius: 6 },
})
