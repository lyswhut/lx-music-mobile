import { memo, useMemo, useRef, useState } from 'react'
import { Keyboard, ScrollView, StyleSheet, View } from 'react-native'
import { useDockInset } from '@/components/BottomDock'
import AppIcon, { type AppIconName } from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import Input, { type InputType } from '@/components/common/Input'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useUserApiList } from '@/store/userApi'
import { buildDirectory, filterDirectory, rememberTarget, type AdvancedPanel, type DirectoryRow, type SettingScreenIds, type SettingTarget } from './sections'

const icons: Record<SettingScreenIds | AdvancedPanel, AppIconName> = {
  basic: 'palette',
  player: 'play-filled',
  source: 'library-filled',
  other: 'folder',
  sync: 'refresh',
  advanced: 'sliders',
  lyrics: 'lyrics',
  list: 'queue',
  search: 'search',
  system: 'settings',
  maintenance: 'trash',
  version: 'arrow-up',
  about: 'info',
}

interface Props {
  active?: SettingTarget
  split?: boolean
  onSelect: (target: SettingTarget) => void
}

export default memo(({ active, split = false, onSelect }: Props) => {
  const t = useI18n()
  const inset = useDockInset()
  const { theme, accent, primaryText, divider, cardBg, cardBorder, chipBorder, radii } = useGlassColors()
  const input = useRef<InputType>(null)
  const list = useRef<ScrollView>(null)
  const [query, setQuery] = useState('')
  const [focused, setFocused] = useState(false)
  const [expanded, setExpanded] = useState(active?.id == 'advanced')
  const sources = useUserApiList()
  const directory = useMemo(() => buildDirectory(t, sources.map(source => source.name)), [t, sources])
  const groups = filterDirectory(directory, query)
  const horizontal = !!active
  const narrowSidebar = horizontal && !split
  const searching = !!query.trim()

  const renderRow = ({ id, panel, title, hint, tint, children }: DirectoryRow, index: number) => {
    const selected = active?.id == id && (active.panel == panel || (!!children && !expanded))
    const highlighted = split && selected
    const compact = !searching && (id == 'version' || id == 'about')
    const nested = !!panel && !searching
    const smallBadge = split || compact || nested
    const press = () => {
      Keyboard.dismiss()
      if (children && (!split || active?.id == id)) {
        setExpanded(!expanded)
        return
      }
      const target = { id, panel: children ? children[0].panel : panel }
      if (target.panel) setExpanded(true)
      rememberTarget(target)
      onSelect(target)
    }
    return (
      <SpringPressable key={panel ?? id} accessibilityRole={horizontal && !children ? 'tab' : 'button'}
        accessibilityLabel={`${title}, ${hint}`} accessibilityState={children ? { expanded } : { selected }}
        contentStyle={[styles.row, horizontal && styles.sideRow, nested && styles.nested,
          selected && { backgroundColor: split ? accent : theme['c-primary-alpha-900'] }]}
        scaleTo={0.985} activeOpacity={0.7} onPress={press}>
        {!narrowSidebar && <View style={[styles.badge, smallBadge && styles.smallBadge, { backgroundColor: tint }]}>
          <AppIcon name={icons[panel ?? id]} color="#FFFFFF" size={smallBadge ? 19 : 23} />
        </View>}
        <View style={[styles.line, (horizontal || compact) && styles.shortLine,
          !horizontal && index > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider }]}>
          <View style={styles.text}>
            <Text size={horizontal || nested ? 15 : 17} numberOfLines={horizontal || searching ? 2 : 1}
              color={highlighted ? primaryText : selected ? accent : theme['c-font']} style={styles.title}>{title}</Text>
            {(searching || (!horizontal && !compact)) &&
              <Text size={13} numberOfLines={searching ? 2 : 1} color={highlighted ? primaryText : theme['c-650']}>{hint}</Text>}
          </View>
          {!horizontal && compact && id == 'version' && <Text size={13} color={theme['c-650']}>{process.versions.app}</Text>}
          {(!horizontal || children) && <AppIcon name={children ? (expanded ? 'chevron-up' : 'chevron-down') : 'chevron-right'}
            color={highlighted ? primaryText : theme['c-500']} size={horizontal ? 16 : 18} />}
        </View>
      </SpringPressable>
    )
  }

  const search = (text: string) => {
    setQuery(text)
    list.current?.scrollTo({ y: 0, animated: false })
  }

  return (
    <View style={styles.directory}>
      <View style={[styles.field, horizontal ? styles.sideField : styles.floatingField,
        { borderColor: focused ? theme['c-primary-alpha-500'] : chipBorder }]}>
        <Glass radius={horizontal ? radii.pill : 24} variant="bar" pressed={focused} live />
        <AppIcon name="search" color={focused ? accent : theme['c-650']} size={horizontal ? 18 : 21}
          onPress={() => { input.current?.focus() }} />
        <Input value={query} onChangeText={search} ref={input} size={horizontal ? 14 : 16} style={styles.input}
          onFocus={() => { setFocused(true) }} onBlur={() => { setFocused(false) }}
          disableFullscreenUI autoCorrect={false} returnKeyType="search" accessibilityRole="search"
          accessibilityLabel={t('setting_search_placeholder')} placeholder={t(narrowSidebar ? 'nav_search' : 'setting_search_placeholder')}
          placeholderTextColor={theme['c-650']} />
        {!!query && <SpringPressable contentStyle={styles.clear} scaleTo={0.86} accessibilityRole="button" accessibilityLabel={t('search_clear')}
          onPress={() => {
            search('')
            input.current?.focus()
          }}>
          <View style={[styles.clearDot, { backgroundColor: theme['c-600'] }]}>
            <AppIcon name="close" size={13} color={theme['c-content-background']} />
          </View>
        </SpringPressable>}
      </View>
      <ScrollView ref={list} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false} contentContainerStyle={narrowSidebar
          ? styles.sideGroups
          : [split ? styles.splitGroups : styles.groups, { paddingBottom: inset + 24 }]}>
        {groups.map(group => (
          <View key={group[0].id} style={!horizontal && [styles.card, { backgroundColor: cardBg, borderColor: cardBorder, borderRadius: radii.card }]}>
            {group.flatMap(row => expanded && row.children ? [row, ...row.children] : [row]).map(renderRow)}
          </View>
        ))}
        {!groups.length && <Text accessibilityLiveRegion="polite" style={styles.empty} color={theme['c-650']}>
          {t('setting_search_empty')}
        </Text>}
      </ScrollView>
    </View>
  )
})

const styles = StyleSheet.create({
  directory: { flex: 1 },
  field: { flexDirection: 'row', alignItems: 'center', borderWidth: 0.75, borderRadius: 24, paddingLeft: 16, height: 48 },
  floatingField: {
    position: 'absolute',
    zIndex: 1,
    top: 6,
    left: 0,
    right: 0,
    elevation: 5,
    backgroundColor: '#ffffff01',
    shadowColor: '#39394a',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
  },
  sideField: { height: 44, paddingLeft: 10, marginBottom: 6 },
  input: { height: 44, paddingLeft: 9, paddingRight: 10 },
  clear: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  clearDot: { width: 19, height: 19, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  groups: { paddingTop: 72, gap: 20 },
  splitGroups: { paddingTop: 10, gap: 16 },
  sideGroups: { gap: 8 },
  card: { borderWidth: 0.75, overflow: 'hidden' },
  row: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 14, gap: 12 },
  sideRow: { paddingLeft: 10, borderRadius: 16 },
  nested: { paddingLeft: 26 },
  badge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderColor: 'rgba(255,255,255,0.22)',
    borderWidth: 0.75,
  },
  smallBadge: { width: 30, height: 30, borderRadius: 9, marginHorizontal: 3 },
  line: { flex: 1, flexDirection: 'row', alignItems: 'center', minHeight: 68, paddingVertical: 11, gap: 8 },
  shortLine: { minHeight: 50, paddingVertical: 8 },
  text: { flex: 1, gap: 3 },
  title: { fontWeight: '600', letterSpacing: -0.25 },
  empty: { textAlign: 'center', marginTop: 36 },
})
