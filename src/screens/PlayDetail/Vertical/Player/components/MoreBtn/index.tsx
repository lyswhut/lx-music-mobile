import { Animated, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Glass from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import QualityButton from '@/screens/PlayDetail/components/QualityButton'
import { useTheme } from '@/store/theme/hook'
import PlayModeBtn from './PlayModeBtn'
import { type PlayerPanel } from '../../..'

export interface ToolbarProps {
  selection: { lyrics: Animated.AnimatedMultiplication<number>, queue: Animated.Value }
  panel: PlayerPanel
  onSelect: (panel: PlayerPanel) => void
}

export default ({ panel, onSelect, selection }: ToolbarProps) => {
  const theme = useTheme()
  const t = useI18n()
  const button = (mode: 'lyrics' | 'queue') => {
    const selected = panel == mode
    const progress = selection[mode]
    const color = selected ? theme['c-primary'] : theme['c-750']
    return (
      <SpringPressable
        accessibilityRole="button"
        accessibilityState={{ selected }}
        scaleTo={0.93}
        style={styles.slot}
        contentStyle={styles.button}
        onPress={() => { onSelect(selected && mode == 'lyrics' ? 'cover' : mode) }}
      >
        <Animated.View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            styles.activePill,
            {
              backgroundColor: theme.isDark ? 'rgba(255,255,255,0.14)' : 'rgba(255,255,255,0.72)',
              borderColor: theme.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.92)',
              opacity: progress,
              transform: [{ scale: progress.interpolate({ inputRange: [0, 1], outputRange: [0.8, 1] }) }],
            },
          ]}
        >
          <View style={[StyleSheet.absoluteFill, { borderRadius: 28, backgroundColor: theme['c-primary-alpha-900'], opacity: 0.72 }]} />
        </Animated.View>
        <MaterialIcons name={mode == 'lyrics' ? 'lyrics' : 'queue-music'} size={22} color={color} />
        <Text numberOfLines={1} size={11} color={color} style={[styles.label, selected && styles.selectedLabel]}>
          {t(mode == 'lyrics' ? 'now_lyrics' : 'now_queue')}
        </Text>
      </SpringPressable>
    )
  }

  return (
    <View
      style={[
        styles.container,
        { borderColor: theme.isDark ? 'rgba(255,255,255,0.18)' : 'rgba(255,255,255,0.78)' },
      ]}
    >
      <Glass radius={32} variant="dock" live />
      {button('lyrics')}
      <QualityButton toolbar />
      <PlayModeBtn />
      {button('queue')}
    </View>
  )
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 32,
    borderWidth: StyleSheet.hairlineWidth * 1.4,
    padding: 4,
    backgroundColor: '#ffffff01',
    elevation: 9,
    shadowColor: '#1f1824',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.16,
    shadowRadius: 16,
  },
  slot: { flex: 1 },
  button: { minHeight: 52, justifyContent: 'center', alignItems: 'center', gap: 2, borderRadius: 28 },
  activePill: { borderRadius: 28, borderWidth: StyleSheet.hairlineWidth * 1.4, overflow: 'hidden' },
  label: { fontWeight: '600' },
  selectedLabel: { fontWeight: '700' },
})
