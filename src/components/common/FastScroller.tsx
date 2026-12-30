import { memo, useMemo, useRef, useState } from 'react'
import { StyleSheet, Text, View, type GestureResponderEvent } from 'react-native'
import { useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'
import { getIndexLetter } from '@/utils/pinyin'
import Glass, { useGlassColors } from './Glass'

const letters = Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ#')
const diameter = 62
const maxHeight = 432
export const INDEX_MIN_TRACKS = 30
export const INDEX_WIDTH = 26

interface Props {
  tracks: LX.Music.MusicInfo[]
  bottom: number
  onJump: (index: number) => void
}

export default memo(({ tracks, bottom, onJump }: Props) => {
  const { theme, accent, divider } = useGlassColors()
  const t = useI18n()
  const [height, setHeight] = useState(maxHeight)
  const [active, setActive] = useState(-1)
  const [selected, setSelected] = useState('')
  const last = useRef(-1)
  const first = useMemo(() => {
    const map = new Map<string, number>()
    tracks.forEach(({ name }, index) => {
      const letter = getIndexLetter(name)
      if (!map.has(letter)) map.set(letter, index)
    })
    return map
  }, [tracks])
  const step = height / letters.length
  const jump = (letter: string) => {
    const index = first.get(letter)
    if (index == null) return
    setSelected(letter)
    onJump(index)
  }
  const move = ({ nativeEvent }: GestureResponderEvent) => {
    if (!height) return
    const slot = Math.min(letters.length - 1, Math.max(0, Math.floor(nativeEvent.locationY / step)))
    if (slot == last.current) return
    last.current = slot
    setActive(slot)
    haptic.tick()
    jump(letters[slot])
  }
  const release = () => {
    last.current = -1
    setActive(-1)
  }
  const available = letters.filter(letter => first.has(letter))
  const top = Math.max(0, Math.min(height - diameter, (active + 0.5) * step - diameter / 2))
  return (
    <View pointerEvents="box-none" style={[styles.frame, { bottom: bottom + 4 }]}>
      <View style={styles.rail} pointerEvents="box-only" onLayout={e => { setHeight(e.nativeEvent.layout.height) }}
        onStartShouldSetResponder={() => true} onResponderGrant={event => { move(event); return true }}
        onResponderMove={move} onResponderTerminationRequest={() => false}
        onResponderRelease={release} onResponderTerminate={release}
        accessible accessibilityRole="adjustable" accessibilityLabel={`${t('list_sort_modal_by_name')} A–Z #`}
        accessibilityValue={{ text: selected }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={({ nativeEvent }) => {
          const direction = nativeEvent.actionName == 'increment' ? 1 : -1
          const index = available.indexOf(selected)
          const next = index < 0 && direction < 0 ? available.length - 1 : index + direction
          if (available[next]) jump(available[next])
        }}>
        {letters.map((letter, i) => (
          <View key={letter} style={styles.slot}>
            <Text allowFontScaling={false} style={[styles.letter, {
              fontSize: Math.max(1, Math.min(11, step * 0.82)),
              color: i == active ? accent : first.has(letter) ? theme['c-750'] : theme['c-350'],
            }]}>{letter}</Text>
          </View>
        ))}
        {active >= 0 && <View pointerEvents="none" style={[styles.bubble, { top, borderColor: divider }]}>
          <Glass radius={diameter / 2} variant="lens" live />
          <Text allowFontScaling={false} style={[styles.initial, { color: accent }]}>{letters[active]}</Text>
        </View>}
      </View>
    </View>
  )
})

const styles = StyleSheet.create({
  frame: { position: 'absolute', right: 0, top: 4, width: INDEX_WIDTH, justifyContent: 'center' },
  rail: { height: '100%', maxHeight },
  slot: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  letter: { includeFontPadding: false, fontWeight: '700' },
  bubble: {
    position: 'absolute',
    right: INDEX_WIDTH + 10,
    width: diameter,
    height: diameter,
    borderRadius: diameter / 2,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  initial: { fontSize: 30, fontWeight: '700', includeFontPadding: false },
})
