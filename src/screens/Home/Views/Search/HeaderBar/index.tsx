import { type RefObject } from 'react'
import { StyleSheet, TouchableOpacity, View } from 'react-native'
import { DockField } from '@/components/BottomDock'
import AppIcon from '@/components/common/AppIcon'
import Glass from '@/components/common/Glass'
import Input, { type InputType } from '@/components/common/Input'
import Text from '@/components/common/Text'
import FilterTabs from '@/components/common/FilterTabs'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import { type SearchType } from '@/store/search/state'
import { useResponsive } from '@/utils/responsive'

export const FIELD_HEIGHT = 54
export const TITLE_HEIGHT = 60
export { TABS_HEIGHT } from '@/components/common/FilterTabs'

interface Props {
  input: RefObject<InputType>
  docked: boolean
  text: string
  showTitle: boolean
  showTabs: boolean
  type: SearchType
  onType: (type: SearchType) => void
  onChange: (value: string) => void
  onSearch: (value: string) => void
  onFocus: () => void
  onBlur: () => void
  active: boolean
  suggesting: boolean
}

export default ({ input, text, active, suggesting, docked, showTitle, showTabs, type, onType, onChange, onSearch, onFocus, onBlur }: Props) => {
  const t = useI18n()
  const theme = useTheme()
  const { isWide, gutter } = useResponsive()
  const field = (
    <View style={[styles.field, { borderColor: theme.isDark ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.86)' }, docked && styles.docked]}>
      <Glass radius={docked ? 24 : 25} variant="bar" pressed={active} live />
      <TouchableOpacity style={styles.search} accessibilityLabel={t('nav_search')} accessibilityRole="button"
        onPress={() => { if (text.trim()) onSearch(text.trim()); else input.current?.focus() }}>
        <AppIcon name="search" color={active ? theme['c-font'] : theme['c-750']} size={23} />
      </TouchableOpacity>
      <Input ref={input} disableFullscreenUI size={16} placeholder={docked ? t('nav_search') : t('search_placeholder')} placeholderTextColor={theme['c-750']}
        value={text} style={styles.input} returnKeyType="search" onChangeText={onChange}
        onFocus={onFocus} onBlur={onBlur} onSubmitEditing={({ nativeEvent }) => { onSearch(nativeEvent.text.trim()) }} />
      {!!text && <TouchableOpacity style={styles.clear} accessibilityRole="button" accessibilityLabel={t('search_clear')}
        onPress={() => { onChange(''); input.current?.focus() }}>
        <View style={[styles.clearDot, { backgroundColor: theme['c-600'] }]}>
          <AppIcon name="close" size={14} color={theme['c-content-background']} />
        </View>
      </TouchableOpacity>}
    </View>
  )
  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.container,
        isWide && { paddingHorizontal: gutter },
        { backgroundColor: showTabs ? (theme.isDark ? 'rgba(20,20,24,0.88)' : 'rgba(255,255,255,0.88)') : 'transparent' },
      ]}
    >
      <View pointerEvents="box-none" style={isWide && styles.controls}>
        {showTitle && <View style={[styles.titleRow, !isWide && styles.titleInset]}>
          <Text size={32} style={styles.heading}>{t('nav_search')}</Text>
        </View>}
        {docked
          ? <DockField picker={null} suggesting={suggesting}>{field}</DockField>
          : <View style={[styles.row, !isWide && styles.fieldInset]}>{field}</View>}
        {showTabs && <FilterTabs<SearchType> value={type} onChange={onType} items={[
          { action: 'best', label: t('search_tab_all') },
          { action: 'music', label: t('search_tab_music') },
          { action: 'artist', label: t('artist_page_title') },
          { action: 'album', label: t('search_tab_album') },
          { action: 'songlist', label: t('search_type_songlist') },
        ]} />}
      </View>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { position: 'absolute', top: 0, left: 0, right: 0, zIndex: 3 },
  controls: { alignSelf: 'center', width: '100%', maxWidth: 720 },
  titleRow: { justifyContent: 'center', height: TITLE_HEIGHT },
  titleInset: { marginHorizontal: 20 },
  heading: { fontWeight: '800', letterSpacing: -0.8 },
  row: { flexDirection: 'row', height: FIELD_HEIGHT, alignItems: 'center' },
  fieldInset: { marginHorizontal: 18 },
  field: {
    flexDirection: 'row',
    flex: 1,
    height: 50,
    paddingRight: 7,
    alignItems: 'center',
    borderRadius: 26,
    borderWidth: StyleSheet.hairlineWidth * 1.6,
    backgroundColor: '#ffffff01',
    elevation: 7,
    shadowColor: '#54545c',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.14,
    shadowRadius: 12,
  },
  docked: { height: 48, borderRadius: 24, paddingRight: 2, borderWidth: 0, elevation: 0 },
  search: { height: 48, width: 39, paddingLeft: 3, alignItems: 'center', justifyContent: 'center' },
  input: { height: 48, paddingLeft: 0 },
  clear: { width: 38, height: 48, alignItems: 'center', justifyContent: 'center' },
  clearDot: { width: 17, height: 17, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
})
