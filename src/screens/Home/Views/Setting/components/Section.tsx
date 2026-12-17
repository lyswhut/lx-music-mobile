import { createContext, useContext } from 'react'
import { StyleSheet, View } from 'react-native'

import { useGlassColors } from '@/components/common/Glass'
import Text from '@/components/common/Text'

export const ShowSectionTitles = createContext(true)

interface Props {
  title: string
  children: React.ReactNode | React.ReactNode[]
}

export default ({ title, children }: Props) => {
  const { theme, cardBg, cardBorder, radii } = useGlassColors()
  const showTitle = useContext(ShowSectionTitles)

  return (
    <View style={styles.container}>
      {showTitle && <Text accessibilityRole="header" color={theme['c-650']} style={styles.title} size={15}>{title}</Text>}
      <View style={[styles.card, { backgroundColor: cardBg, borderColor: cardBorder, borderRadius: radii.card }]}>
        {children}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { marginBottom: 20 },
  card: {
    borderWidth: 0.75,
    paddingVertical: 18,
    paddingRight: 16,
  },
  title: {
    fontWeight: '600',
    letterSpacing: -0.15,
    paddingLeft: 16,
    marginBottom: 8,
  },
})
