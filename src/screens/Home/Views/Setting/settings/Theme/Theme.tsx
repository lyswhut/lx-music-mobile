import { memo } from 'react'
import { Pressable, StyleSheet, Switch, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { getContrastTextColor } from '@/components/common/Glass'
import GlassTabs from '@/components/common/GlassTabs'
import Text from '@/components/common/Text'
import { ACCENT_PRESETS, setThemeAppearance, type ThemeAccentId } from '@/core/theme'
import { useI18n } from '@/lang'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import themeState from '@/store/theme/state'
import SubTitle from '../../components/SubTitle'

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const mode = useSettingValue('theme.mode')
  const accent = useSettingValue('theme.accent')
  const oled = useSettingValue('theme.oledBlack')
  const modes = [
    { id: 'system', label: t('theme_mode_system') },
    { id: 'light', label: t('theme_mode_light') },
    { id: 'dark', label: t('theme_mode_dark') },
  ] as const

  const swatch = (id: ThemeAccentId, color: string) => {
    const selected = accent == id
    return (
      <Pressable key={id} accessibilityRole="radio" accessibilityState={{ checked: selected }}
        accessibilityLabel={t(`theme_accent_${id}`)} style={styles.target} onPress={() => { setThemeAppearance({ accent: id }) }}>
        <View style={[styles.ring, { borderColor: selected ? theme['c-primary'] : 'transparent' }]}>
          <View style={[styles.swatch, { backgroundColor: color }]}>
            {(selected || id == 'cover') && <AppIcon name={selected ? 'check' : 'sparkles'} size={17} color={getContrastTextColor(color)} />}
          </View>
        </View>
      </Pressable>
    )
  }

  return (
    <>
      <SubTitle title={t('theme_mode_title')}>
        <GlassTabs compact items={modes} value={mode} onChange={mode => { setThemeAppearance({ mode }) }} />
      </SubTitle>
      <SubTitle title={t('theme_accent_title')}>
        <View style={styles.row} accessibilityRole="radiogroup">
          {ACCENT_PRESETS.map(({ id, hex, darkHex }) => swatch(id, theme.isDark ? darkHex : hex))}
          {swatch('cover', themeState.coverAccentColor ?? theme['c-theme'])}
        </View>
        <View style={styles.caption}>
          <Text size={13} color={theme['c-primary']}>{t(`theme_accent_${accent}`)}</Text>
          {accent != 'cover' && <Text size={13} color={theme['c-650']}>{t('theme_accent_cover')}</Text>}
        </View>
      </SubTitle>
      {mode != 'light' && <View style={[styles.row, styles.oled]}>
        <View style={styles.copy}>
          <Text>{t('theme_oled_black')}</Text>
          <Text size={13} color={theme['c-650']}>{t('theme_oled_black_desc')}</Text>
        </View>
        <Switch accessibilityLabel={t('theme_oled_black')} value={oled} trackColor={{ true: theme['c-primary'] }}
          onValueChange={oledBlack => { setThemeAppearance({ oledBlack }) }} />
      </View>}
    </>
  )
})

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  target: { flex: 1, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { width: 36, height: 36, borderRadius: 18, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  swatch: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  caption: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 3 },
  oled: { marginLeft: 15, marginBottom: 18, gap: 10 },
  copy: { flex: 1, gap: 4 },
})
