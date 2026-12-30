import { useRef, useState } from 'react'
import { type ScrollView, StyleSheet, View } from 'react-native'
import PlaylistImportSheet from '@/components/PlaylistImportSheet'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassTabs from '@/components/common/GlassTabs'
import HorizontalRail from '@/components/common/HorizontalRail'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { CURATED_MOODS, type MoodId, type PlaylistFilters, type PlaylistSort } from '@/core/unifiedSonglist'
import { useI18n } from '@/lang'
import { TYPOGRAPHY } from '@/theme/typography'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { useResponsive } from '@/utils/responsive'
import TagList from '../TagList'
import { findTag } from '../TagList/List'
import { tagLabel } from '../TagList/TagGroup'

interface Props {
  value: PlaylistFilters
  onChange: (filters: PlaylistFilters) => void
}

export default ({ value, onChange }: Props) => {
  const t = useI18n()
  const { theme, accent, divider } = useGlassColors()
  const { width, height, contentMaxWidth, gutter, isTablet } = useResponsive()
  const compact = width >= 650 && height < 500
  const reduced = useReducedMotion()
  const rail = useRef<ScrollView>(null)
  const positions = useRef<Partial<Record<MoodId, number>>>({})
  const [sheet, setSheet] = useState<'categories' | 'import'>()
  const { moodId, sort, customTag } = value
  const tag = customTag && findTag(customTag)
  const selectedStyle = { backgroundColor: theme['c-primary-alpha-800'], borderColor: theme['c-primary-alpha-700'] }
  const action = [styles.action, { borderColor: divider }]
  const select = (id: MoodId) => {
    if (!customTag && moodId == id) return
    haptic.tick()
    onChange({ moodId: id, sort })
    rail.current?.scrollTo({ x: Math.max(0, positions.current[id]! - 36), animated: !reduced })
  }

  return (
    <View style={[styles.header, { maxWidth: contentMaxWidth }, compact && styles.compact]}>
      <View style={[styles.heading, { paddingHorizontal: gutter }, compact && styles.shortHeading]}>
        <Text accessibilityRole="header" style={[styles.title, compact && TYPOGRAPHY.title]} numberOfLines={1} adjustsFontSizeToFit>
          {t('songlist_discover_title')}
        </Text>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('songlist_all_categories')}
          scaleTo={0.9} onPress={() => { setSheet('categories') }} contentStyle={action}>
          <Glass variant="chip" radius={22} live />
          <AppIcon name="filter" size={21} color={tag ? accent : theme['c-font']} />
        </SpringPressable>
        <SpringPressable accessibilityRole="button" accessibilityLabel={t('songlist_import_link')}
          scaleTo={0.9} onPress={() => { setSheet('import') }} contentStyle={action}>
          <Glass variant="chip" radius={22} live />
          <AppIcon name="link" size={21} />
        </SpringPressable>
      </View>
      <View style={[styles.filters, { paddingRight: gutter }, compact && styles.rail]}>
        <View style={styles.rail}>
          <HorizontalRail ref={rail} contentContainerStyle={[styles.moods, { paddingLeft: gutter }]}>
            {!!tag && (
              <SpringPressable accessibilityRole="button" accessibilityLabel={`${t('close')} ${tagLabel(tag)}`}
                contentStyle={[styles.pill, selectedStyle]} onPress={() => { select('featured') }}>
                <Text style={styles.selected} size={14} color={theme['c-primary-dark-400']}>{tagLabel(tag)}</Text>
                <AppIcon name="close" color={theme['c-primary-dark-400']} size={13} />
              </SpringPressable>
            )}
            {CURATED_MOODS.map(({ id }) => {
              const selected = !customTag && id == moodId
              const label = t(`songlist_mood_${id}`)
              return (
                <SpringPressable key={id} accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={label}
                  onLayout={({ nativeEvent: { layout } }) => {
                    positions.current[id] = layout.x
                    if (selected) rail.current?.scrollTo({ x: Math.max(0, layout.x - 36), animated: false })
                  }}
                  onPress={() => { select(id) }} contentStyle={[styles.pill, selected ? selectedStyle : { borderColor: divider }]}>
                  {!selected && <Glass variant="chip" radius={19} />}
                  <Text style={selected ? styles.selected : styles.label} size={14}
                    color={selected ? theme['c-primary-dark-400'] : theme['c-750']}>
                    {isTablet || global.i18n.locale == 'en_us' ? label : label.slice(0, 2)}
                  </Text>
                </SpringPressable>
              )
            })}
          </HorizontalRail>
        </View>
        <GlassTabs<PlaylistSort> compact value={sort} items={[
          { id: 'popular', label: t('songlist_sort_popular') },
          { id: 'newest', label: t('songlist_sort_newest') },
        ]} onChange={next => { if (sort != next) onChange({ ...value, sort: next }) }} />
      </View>
      {sheet == 'categories' && <TagList activeTag={customTag} onClose={() => { setSheet(undefined) }}
        onTagChange={name => {
          rail.current?.scrollTo({ x: 0, animated: !reduced })
          onChange({ moodId: 'featured', sort, customTag: name })
        }} />}
      <PlaylistImportSheet visible={sheet == 'import'} onClose={() => { setSheet(undefined) }} />
    </View>
  )
}

const styles = StyleSheet.create({
  header: { alignSelf: 'center', width: '100%', paddingTop: 4, paddingBottom: 12, gap: 12 },
  compact: { flexDirection: 'row', gap: 0, paddingBottom: 6 },
  heading: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  shortHeading: { width: 246, paddingRight: 0 },
  title: { ...TYPOGRAPHY.largeTitle, flex: 1 },
  action: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
  filters: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  rail: { flex: 1 },
  moods: { paddingRight: 2, gap: 8 },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    minHeight: 38,
    paddingHorizontal: 15,
    borderRadius: 19,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    overflow: 'hidden',
  },
  label: { fontWeight: '500' },
  selected: { fontWeight: '700' },
})
