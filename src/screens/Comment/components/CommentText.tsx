import { memo, useMemo, useState } from 'react'
import { View } from 'react-native'
import { createStyle } from '@/utils/tools'
import { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'

const TEXT_LIMIT = 160
const SUB_TEXT_LIMIT = TEXT_LIMIT * 1.2
// const CHAR_RXP = /\n/g

export default memo(({ text }: { text: string }) => {
  const [show, setShow] = useState(false)
  const { theme, accent } = useGlassColors()
  const t = useI18n()

  const length = useMemo(() => {
    // text.length + (text.match(CHAR_RXP)?.length ?? 0) * 40
    let count = 0
    let bCount = 0
    let subLength = 0
    for (let i = 0; i < text.length; i++) {
      let char = text.charAt(i)
      if (char == '\n') {
        count += bCount * 24 + 20
        bCount++
      } else {
        count++
        if (char.trim() != '') bCount &&= 0
      }
      if (!subLength && count > TEXT_LIMIT) subLength = i
      if (count >= SUB_TEXT_LIMIT) return subLength
    }
    return 0
  }, [text])

  return (
    length ? (
      <View>
        {
          show ? <Text selectable style={styles.text}>{text}</Text>
            : <Text selectable style={styles.text}>{text.substring(0, length)} <Text color={theme['c-font-label']}>……</Text></Text>
        }
        <SpringPressable accessibilityRole="button" accessibilityState={{ expanded: show }}
          style={styles.toggle} hitSlop={6} onPress={() => { setShow(!show) }}>
          <Text size={13} style={styles.label} color={accent}>{t(show ? 'comment_hide_text' : 'comment_show_text')}</Text>
        </SpringPressable>
      </View>
    ) : <Text selectable style={styles.text}>{text}</Text>
  )
})

const styles = createStyle({
  text: {
    marginTop: 5,
    lineHeight: 22,
  },
  toggle: {
    marginTop: 8,
    alignSelf: 'flex-end',
  },
  label: { fontWeight: '600' },
})
