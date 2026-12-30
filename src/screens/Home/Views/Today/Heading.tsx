import { type ReactNode } from 'react'
import { Pressable, StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useResponsive } from '@/utils/responsive'

interface Props {
  title: string
  /** A short reason or count that explains why the section is on the page. */
  subtitle?: string
  onPress?: () => void
  onEdit: () => void
  children?: ReactNode
}

export default ({ title, subtitle, onPress, onEdit, children }: Props) => {
  const t = useI18n()
  const { theme } = useGlassColors()
  const { isWide } = useResponsive()
  return (
    <View style={styles.section}>
      <Pressable
        accessibilityRole={onPress ? 'button' : 'header'}
        accessibilityLabel={subtitle ? `${title} · ${subtitle}` : title}
        // Long press is invisible to TalkBack users, so expose it as a named action.
        accessibilityActions={[{ name: 'longpress', label: t('home_edit_title') }]}
        onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName == 'longpress') onEdit() }}
        hitSlop={4}
        onPress={onPress}
        onLongPress={onEdit}
        style={({ pressed }) => [styles.heading, pressed && styles.pressed]}
      >
        <View style={styles.copy}>
          <View style={styles.titleRow}>
            <Text numberOfLines={isWide ? 2 : 1} style={styles.title} size={20}>{title}</Text>
            {onPress && <AppIcon name="chevron-right" size={16} color={theme['c-550']} style={styles.chevron} />}
          </View>
          {!!subtitle && <Text numberOfLines={1} style={styles.subtitle} size={12.5} color={theme['c-650']}>{subtitle}</Text>}
        </View>
      </Pressable>
      {children}
    </View>
  )
}

const styles = StyleSheet.create({
  section: { marginTop: 26, flexDirection: 'row', alignItems: 'center', marginRight: -10, marginBottom: 8 },
  heading: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 40 },
  copy: { flexShrink: 1, gap: 1.5 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  title: { flexShrink: 1, fontWeight: '700', letterSpacing: -0.4 },
  chevron: { marginTop: 1 },
  subtitle: { fontWeight: '500' },
  pressed: { opacity: 0.65 },
})
