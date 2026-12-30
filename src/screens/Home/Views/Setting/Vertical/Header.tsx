import { useCallback, useContext, useEffect } from 'react'
import { StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { SelectionBack } from '@/components/OnlineList/MultipleModeBar'
import { useI18n } from '@/lang'
import { useNavActiveId } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { sectionTitle, type SettingTarget } from './sections'

const BackButton = ({ onBack }: { onBack: () => void }) => {
  const t = useI18n()
  const { accent } = useGlassColors()
  const active = useNavActiveId() == 'nav_setting'
  const headerBack = useContext(SelectionBack)

  useBackHandler(useCallback(() => {
    if (!active || Object.keys(commonState.componentIds).length != 1) return false
    onBack()
    return true
  }, [active, onBack]))

  useEffect(() => {
    if (!active || !headerBack) return
    headerBack.current = onBack
    return () => { headerBack.current = null }
  }, [active, headerBack, onBack])

  return (
    <SpringPressable accessibilityRole="button" accessibilityLabel={t('back')} accessibilityHint={t('setting_all_sections')}
      contentStyle={styles.back} scaleTo={0.9} onPress={onBack}>
      <Glass radius={22} variant="chip" live />
      <AppIcon name="back" size={24} color={accent} />
    </SpringPressable>
  )
}

export default ({ target, onBack }: { target: SettingTarget, onBack?: () => void }) => {
  const t = useI18n()
  return (
    <View style={styles.header}>
      {onBack && <BackButton onBack={onBack} />}
      <Text accessibilityRole="header" numberOfLines={2} size={22} style={[styles.title, !onBack && styles.centered]}>
        {sectionTitle(t, target.id, target.panel)}
      </Text>
    </View>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12, marginTop: 6, marginBottom: 16 },
  back: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 3,
    backgroundColor: '#ffffff01',
    shadowColor: '#39394a',
    shadowOpacity: 0.1,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 3 },
  },
  title: { flex: 1, fontWeight: '700', letterSpacing: -0.4 },
  centered: { textAlign: 'center' },
})
