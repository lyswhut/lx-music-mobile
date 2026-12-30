import { memo, useEffect, useRef, useState } from 'react'
import { Animated, Image, Platform, Pressable, requireNativeComponent, StyleSheet, View, type ViewProps } from 'react-native'
import { useGlassColors } from '@/components/common/Glass'
import { type ParticleKind } from '@/core/solarTerms'
import { haptic } from '@/utils/haptics'
import { glowMask, useAmbientLoop } from './AtmosphereHeader'

interface NativeSnowCapProps extends ViewProps {
  active: boolean
  dark: boolean
  reduced: boolean
  radius: number
  overhang: number
  shakeToken: number
  onSnowShake?: () => void
}

const NativeSnowCap = Platform.OS == 'android'
  ? requireNativeComponent<NativeSnowCapProps>('LXSnowCapView')
  : null

const SNOW_OVERHANG = 22

interface Props {
  mode: ParticleKind
  tint: string
  active: boolean
  reduced: boolean
  scrollY: Animated.Value
}

interface SnowCapProps {
  active: boolean
  reduced: boolean
  radius: number
  resetKey?: number
  /** Allow tapping the snow ridge to shake it off. Defaults to true. */
  interactive?: boolean
  /** Fired whenever the snowbank shakes off (auto, tap, or refresh) so the card can shiver in sync. */
  onShake?: () => void
}

type LayerProps = Pick<Props, 'active' | 'tint'>
type Particle = [left: number, size: number, offset: number]

const HEIGHT = 310
const AMBIENT_HEIGHT = 280
// Left (%), size, phase. Keep compositions deterministic across renders.
const rain: Particle[] = [
  [14, 24, 0.29], [31, 36, 0.77], [47, 28, 0.09],
  [65, 38, 0.52], [78, 22, 0.88], [96, 32, 0.38],
]
// Three depth layers for realistic snowfall: far dust, mid 6-arm crystals, near soft bokeh flakes.
const farSnow: Particle[] = [
  [5, 3, 0.14], [19, 3.5, 0.62], [38, 3, 0.88],
  [56, 4, 0.31], [74, 3.5, 0.73], [91, 3, 0.45],
]
const crystalSnow: Particle[] = [
  [12, 10, 0.08], [29, 12, 0.51], [48, 9, 0.82],
  [67, 11.5, 0.27], [83, 10, 0.66], [94, 8.5, 0.93],
]
const nearSnow: Particle[] = [
  [22, 10, 0.36], [44, 12, 0.17], [63, 9.5, 0.78], [86, 11, 0.54],
]
const foliage: Particle[] = [[11, 6, 0.18], [34, 8, 0.72], [57, 7, 0.43], [79, 6.5, 0.91]]
const stars: Array<[left: number, top: number, size: number, offset: number]> = [
  [8, 78, 2.5, 0.12], [22, 26, 3, 0.68], [36, 108, 2, 0.34], [51, 46, 3.5, 0.49],
  [66, 89, 2.5, 0.83], [77, 17, 2, 0.25], [93, 64, 3, 0.95],
]

// Two native clocks per scene. Phase offsets stagger the particles without JS timers.
const usePhases = (active: boolean, slow: number, fast: number) => {
  const a = useAmbientLoop(active, slow, 'repeat')
  const b = useAmbientLoop(active, fast, 'repeat')
  return (index: number, offset: number) => Animated.modulo(Animated.add(index % 2 ? b : a, offset), 1)
}

const useFall = (active: boolean, slow: number, fast: number, height = AMBIENT_HEIGHT) => {
  const phaseAt = usePhases(active, slow, fast)
  return (index: number, offset: number) => {
    const phase = phaseAt(index, offset)
    return {
      phase,
      opacity: phase.interpolate({ inputRange: [0, 0.12, 0.74, 0.97, 1], outputRange: [0, 1, 1, 0, 0] }),
      translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [-18, height] }),
    }
  }
}

const RainLayer = ({ active, tint }: LayerProps) => {
  const fall = useFall(active, 2080, 1560)
  return rain.map(([left, size, offset], index) => {
    const { phase, opacity, translateY } = fall(index, offset)
    const translateX = phase.interpolate({ inputRange: [0, 1], outputRange: [34, -34] })
    return (
      <Animated.View key={left} style={[styles.particle, {
        left: `${left}%`,
        width: 1.2,
        height: size,
        backgroundColor: tint,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate: '14deg' }],
      }]} />
    )
  })
}

// Each axis carries a pair of tiny opposing forks.
const CrystalFlake = ({ size, color }: { size: number, color: string }) => {
  const fork = { width: size * 0.22, height: size * 0.22, borderColor: color }
  return (
    <View style={[styles.crystal, { width: size, height: size }]}>
      {[0, 60, 120].map(angle => (
        <View key={angle} style={[styles.arm, { height: size, backgroundColor: color, transform: [{ rotate: `${angle}deg` }] }]}>
          <View style={[styles.fork, fork, styles.upperFork]} />
          <View style={[styles.fork, fork, styles.lowerFork]} />
        </View>
      ))}
      <View style={[styles.iceCore, { borderColor: color }]} />
    </View>
  )
}

const Snowfall = ({ active, isDark }: { active: boolean, isDark: boolean }) => {
  const farFall = useFall(active, 16800, 14200, HEIGHT)
  const midFall = useFall(active, 12200, 9800, HEIGHT)
  const nearFall = useFall(active, 8600, 7200, HEIGHT)
  const crystalColor = isDark ? '#D3E9FF' : '#80ACD7'
  const haloColor = isDark ? 'rgba(224,240,255,0.52)' : 'rgba(130,175,224,0.48)'
  const coreColor = isDark ? '#FFFFFF' : '#EBF4FF'

  return (
    <>
      {farSnow.map(([left, size, offset], index) => {
        const { phase, opacity, translateY } = farFall(index, offset)
        const translateX = phase.interpolate({ inputRange: [0, 0.35, 0.7, 1], outputRange: [-4, 5, -5, 4] })
        return (
          <Animated.Image key={`f_${left}`} source={glowMask} style={[styles.particle, {
            left: `${left}%`,
            width: size * 1.6,
            height: size * 1.6,
            tintColor: crystalColor,
            opacity: Animated.multiply(opacity, isDark ? 0.48 : 0.54),
            transform: [{ translateX }, { translateY }],
          }]} />
        )
      })}
      {crystalSnow.map(([left, size, offset], index) => {
        const { phase, opacity, translateY } = midFall(index, offset)
        const dir = index % 2 ? 1 : -1
        const translateX = phase.interpolate({ inputRange: [0, 0.25, 0.65, 1], outputRange: [0, 11 * dir, -9 * dir, 6 * dir] })
        const rotate = phase.interpolate({ inputRange: [0, 1], outputRange: ['0deg', dir > 0 ? '180deg' : '-180deg'] })
        return (
          <Animated.View key={`m_${left}`} style={[styles.particle, {
            left: `${left}%`,
            opacity: Animated.multiply(opacity, isDark ? 0.72 : 0.68),
            transform: [{ translateX }, { translateY }, { rotate }],
          }]}>
            <CrystalFlake size={size} color={crystalColor} />
          </Animated.View>
        )
      })}
      {nearSnow.map(([left, size, offset], index) => {
        const { phase, opacity, translateY } = nearFall(index, offset)
        const dir = index % 2 ? -1 : 1
        const translateX = phase.interpolate({ inputRange: [0, 0.3, 0.72, 1], outputRange: [-6 * dir, 14 * dir, -10 * dir, 8 * dir] })
        const inner = Math.round(size * 0.48)
        return (
          <Animated.View key={`n_${left}`} style={[styles.particle, styles.bokeh, {
            left: `${left}%`,
            width: size * 1.5,
            height: size * 1.5,
            opacity: Animated.multiply(opacity, isDark ? 0.85 : 0.78),
            transform: [{ translateX }, { translateY }],
          }]}>
            <Image source={glowMask} style={[styles.glow, { tintColor: haloColor }]} />
            <View style={{ width: inner, height: inner, borderRadius: inner / 2, backgroundColor: coreColor }} />
          </Animated.View>
        )
      })}
    </>
  )
}

const Foliage = ({ active, tint, autumn }: LayerProps & { autumn: boolean }) => {
  const fall = useFall(active, 14800, 11200)
  const color = autumn ? '#DA963F' : '#EF9DAF'
  return foliage.map(([left, size, offset], index) => {
    const { phase, opacity, translateY } = fall(index, offset)
    const rotate = phase.interpolate({
      inputRange: [0, 0.5, 1],
      outputRange: autumn ? ['-42deg', '74deg', '158deg'] : ['-24deg', '38deg', '82deg'],
    })
    const translateX = phase.interpolate({ inputRange: [0, 0.36, 0.64, 1], outputRange: [-24, 19, 10, 52] })
    return (
      <Animated.View key={left} style={[styles.particle, autumn && styles.leaf, {
        left: `${left}%`,
        width: autumn ? size + 2 : size,
        height: size / 2 + (autumn ? 1 : 0.5),
        backgroundColor: index % 2 ? tint : color,
        opacity,
        transform: [{ translateX }, { translateY }, { rotate }],
      }]} />
    )
  })
}

const Stars = ({ active, tint }: LayerProps) => {
  const phaseAt = usePhases(active, 7600, 5400)
  return (
    <>
      <Image source={glowMask} resizeMode="stretch" style={[styles.halo, { tintColor: tint }]} />
      {stars.map(([left, top, size, offset], index) => {
        const phase = phaseAt(index, offset)
        return (
          <Animated.View key={left} style={[styles.particle, {
            left: `${left}%`,
            top,
            width: size,
            height: size,
            backgroundColor: tint,
            opacity: phase.interpolate({
              inputRange: [0, 0.12, 0.38, 0.5, 0.62, 0.88, 1],
              outputRange: [0.24, 0.32, 0.92, 1, 0.92, 0.32, 0.24],
            }),
          }]} />
        )
      })}
    </>
  )
}

const Light = ({ active, tint, mist }: LayerProps & { mist: boolean }) => {
  const phase = useAmbientLoop(active, mist ? 32000 : 14800)
  const layers = mist ? [styles.highMist, styles.lowMist] : [styles.wideBeam, styles.narrowBeam]
  const distance = mist ? 42 : 12
  return layers.map((layer, index) => {
    const translateX = phase.interpolate({ inputRange: [0, 1], outputRange: index ? [distance, -distance] : [-distance, distance] })
    return (
      <Animated.Image key={index} source={glowMask} resizeMode="stretch" style={[layer, {
        tintColor: tint,
        opacity: phase.interpolate({ inputRange: [0, 1], outputRange: index ? [0.85, 0.52] : [0.58, 1] }),
        transform: mist ? [{ translateX }] : [
          { translateX },
          { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [-7, 7] }) },
          { rotate: '26deg' },
        ],
      }]} />
    )
  })
}

export const SnowCap = memo(({ active, reduced, radius, resetKey = 0, interactive = true, onShake }: SnowCapProps) => {
  const { theme } = useGlassColors()
  const [shakeToken, setShakeToken] = useState(0)
  const previousReset = useRef(resetKey)

  useEffect(() => {
    if (resetKey > 0 && resetKey != previousReset.current) {
      setShakeToken(token => token + 1)
      onShake?.()
    }
    previousReset.current = resetKey
  }, [onShake, resetKey])

  if (!NativeSnowCap) return null

  const triggerManualShake = () => {
    haptic.tick()
    setShakeToken(token => token + 1)
    onShake?.()
  }

  return (
    <View pointerEvents="box-none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={styles.snowCap}>
      <NativeSnowCap
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        active={active}
        dark={theme.isDark}
        reduced={reduced}
        radius={radius}
        overhang={SNOW_OVERHANG}
        shakeToken={shakeToken}
        onSnowShake={onShake}
      />
      {interactive && !reduced && active && (
        <Pressable style={styles.snowLip} onPress={triggerManualShake} />
      )}
    </View>
  )
})

export default memo(({ mode, tint, active, reduced, scrollY }: Props) => {
  const { theme } = useGlassColors()
  if (reduced) return null

  const snow = mode == 'snow'
  const strength = mode == 'mist' ? 0.1 : 0.16
  const opacity = snow ? 1 : theme.isDark ? strength + 0.06 : strength
  return (
    <Animated.View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={[styles.canvas, {
        height: snow ? HEIGHT : AMBIENT_HEIGHT,
        opacity: scrollY.interpolate({ inputRange: [0, 190], outputRange: [1, 0], extrapolate: 'clamp' }),
      }]}>
      <View style={[StyleSheet.absoluteFill, { opacity }]}>
        {mode == 'rain' && <RainLayer active={active} tint={tint} />}
        {snow && <Snowfall active={active} isDark={theme.isDark} />}
        {(mode == 'petal' || mode == 'leaf') && <Foliage active={active} tint={tint} autumn={mode == 'leaf'} />}
        {mode == 'stars' && <Stars active={active} tint={tint} />}
        {(mode == 'sunbeam' || mode == 'mist') && <Light active={active} tint={tint} mist={mode == 'mist'} />}
      </View>
    </Animated.View>
  )
})

const styles = StyleSheet.create({
  canvas: { position: 'absolute', top: 0, left: 0, right: 0, overflow: 'hidden' },
  particle: { position: 'absolute', top: 0, borderRadius: 5 },
  crystal: { alignItems: 'center', justifyContent: 'center' },
  arm: { position: 'absolute', width: 1, borderRadius: 0.5, alignItems: 'center' },
  fork: { position: 'absolute', borderRightWidth: 0.8, borderBottomWidth: 0.8 },
  upperFork: { top: 0.5, transform: [{ rotate: '45deg' }] },
  lowerFork: { bottom: 0.5, transform: [{ rotate: '225deg' }] },
  iceCore: { width: 3.2, height: 3.2, borderRadius: 1.6, backgroundColor: '#FFFFFF', borderWidth: 0.6 },
  bokeh: { alignItems: 'center', justifyContent: 'center' },
  glow: { position: 'absolute', width: '100%', height: '100%' },
  leaf: { borderTopLeftRadius: 0, borderBottomRightRadius: 0 },
  halo: { position: 'absolute', top: -36, right: -12, width: 168, height: 168, opacity: 0.58 },
  highMist: { position: 'absolute', top: -8, left: '-20%', width: '115%', height: 138 },
  lowMist: { position: 'absolute', top: 74, right: '-24%', width: '124%', height: 176 },
  wideBeam: { position: 'absolute', top: -172, left: '28%', width: '38%', height: 430 },
  narrowBeam: { position: 'absolute', top: -136, left: '63%', width: '23%', height: 380 },
  snowCap: { position: 'absolute', top: -SNOW_OVERHANG, left: 0, right: 0, height: SNOW_OVERHANG + 104 },
  snowLip: { position: 'absolute', top: 2, left: 8, right: 8, height: SNOW_OVERHANG + 10 },
})
