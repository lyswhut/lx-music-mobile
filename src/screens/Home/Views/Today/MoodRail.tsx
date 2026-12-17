import { useState } from 'react'
import { ActivityIndicator, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Glass, { useGlassColors } from '@/components/common/Glass'
import HorizontalRail from '@/components/common/HorizontalRail'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { type MoodScene, pickLocaleText, playMoodScene } from '@/core/solarTerms'
import { haptic } from '@/utils/haptics'
import { useResponsive } from '@/utils/responsive'

interface Props {
  scenes: MoodScene[]
  connected: boolean
}

export default ({ scenes, connected }: Props) => {
  const { gutter } = useResponsive()
  const { theme, accent, surface, hairline, specularTop } = useGlassColors()
  const [loadingId, setLoadingId] = useState<MoodScene['id']>()
  if (!scenes.length) return null

  const play = async(scene: MoodScene) => {
    haptic.tick()
    setLoadingId(scene.id)
    try {
      await playMoodScene(scene)
    } finally {
      setLoadingId(undefined)
    }
  }

  return (
    <View style={[styles.rail, { marginHorizontal: -gutter }]}>
      <HorizontalRail contentContainerStyle={{ paddingHorizontal: gutter, gap: 8 }}>
        {scenes.map(scene => {
          const loading = loadingId == scene.id
          const color = theme.isDark ? accent : scene.accent ?? accent
          const label = pickLocaleText(scene.label)
          return (
            <SpringPressable
              key={scene.id}
              accessibilityRole="button"
              accessibilityLabel={label}
              accessibilityState={{ busy: loading }}
              disabled={!connected || loadingId != null}
              hitSlop={4}
              scaleTo={0.94}
              contentStyle={[styles.pill, { backgroundColor: surface }, !connected && styles.offline]}
              onPress={() => { void play(scene) }}
            >
              <Glass radius={15} variant="chip" />
              <View pointerEvents="none" style={[styles.rim, { borderColor: hairline, borderTopColor: specularTop }]} />
              {loading
                ? <ActivityIndicator size={13.5} color={color} />
                : <MaterialIcons name={scene.icon} size={13.5} color={color} />}
              <Text numberOfLines={1} size={12.5} color={theme['c-font']} style={styles.label}>{label}</Text>
            </SpringPressable>
          )
        })}
      </HorizontalRail>
    </View>
  )
}

const styles = StyleSheet.create({
  rail: { marginTop: 8, marginBottom: 4 },
  pill: { flexDirection: 'row', alignItems: 'center', height: 30, borderRadius: 15, paddingHorizontal: 11, gap: 5, overflow: 'hidden' },
  offline: { opacity: 0.55 },
  rim: { ...StyleSheet.absoluteFillObject, borderRadius: 15, borderWidth: StyleSheet.hairlineWidth },
  label: { fontWeight: '600', letterSpacing: -0.1 },
})
