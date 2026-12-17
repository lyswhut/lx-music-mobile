import { ScrollView, StyleSheet, Switch, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import GlassSheet from '@/components/common/GlassSheet'
import SpringPressable from '@/components/common/SpringPressable'
import StaggerReveal from '@/components/common/StaggerReveal'
import Text from '@/components/common/Text'
import { type HomeStyle, type useHomeLayout } from '@/core/homeLayout'
import { type LocalizedText, pickLocaleText } from '@/core/solarTerms'
import { useI18n } from '@/lang'
import { haptic } from '@/utils/haptics'

export const featuredCounts = [1, 3, 5] as const
export const featuredSorts = ['hot', 'new'] as const
export interface FeaturedPreferences {
  sort: typeof featuredSorts[number]
  count: typeof featuredCounts[number]
}

interface Props {
  visible: boolean
  onClose: () => void
  layout: ReturnType<typeof useHomeLayout>
  preferences?: FeaturedPreferences
  onChangePreferences: (next: FeaturedPreferences) => void
}

const styleChoices: Array<{ id: HomeStyle, label: LocalizedText }> = [
  { id: 'seasonal', label: { zh_cn: '时令沉浸', zh_tw: '時令沉浸', en_us: 'Seasonal' } },
  { id: 'atmosphere', label: { zh_cn: '氛围卡片', zh_tw: '氛圍卡片', en_us: 'Atmosphere' } },
  { id: 'classic', label: { zh_cn: '经典简洁', zh_tw: '經典簡潔', en_us: 'Classic' } },
]

export default ({ visible, onClose, layout, preferences, onChangePreferences }: Props) => {
  const t = useI18n()
  const { theme, accent, primaryText, divider, surface, hairline, radii } = useGlassColors()
  if (!visible) return null

  const updatePref = (patch: Partial<FeaturedPreferences>) => {
    if (!preferences) return
    haptic.tick()
    onChangePreferences({ ...preferences, ...patch })
  }

  const cardStyle = { backgroundColor: surface, borderColor: hairline, borderRadius: radii.card }
  const renderSwitchRow = (title: string, subtitle: string, value: boolean, onChange: (value: boolean) => void) => (
    <View style={styles.switchRow}>
      <View style={styles.copy}>
        <Text size={15.5} style={styles.label}>{title}</Text>
        <Text size={12.5} color={theme['c-650']}>{subtitle}</Text>
      </View>
      <Switch
        accessibilityLabel={title}
        accessibilityHint={subtitle}
        value={value}
        trackColor={{ true: accent }}
        onValueChange={next => {
          haptic.tick()
          onChange(next)
        }}
      />
    </View>
  )

  return (
    <GlassSheet title={t('home_edit_title')} onClose={onClose}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.group, styles.featuredGroup, cardStyle]}>
          <Text size={13} color={theme['c-650']} style={styles.groupHeading}>
            {pickLocaleText({ zh_cn: '首页样式', zh_tw: '首頁樣式', en_us: 'Home Style' })}
          </Text>
          <View style={[styles.styleTrack, { backgroundColor: divider, borderRadius: radii.pill }]}>
            {styleChoices.map(choice => {
              const selected = layout.homeStyle == choice.id
              return (
                <SpringPressable
                  key={choice.id}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  scaleTo={0.96}
                  style={styles.segmentWrap}
                  contentStyle={[styles.segment, { borderRadius: radii.pill }, selected && { backgroundColor: accent }]}
                  onPress={() => {
                    if (selected) return
                    haptic.tick()
                    layout.setHomeStyle(choice.id)
                  }}
                >
                  <Text size={13} numberOfLines={1} style={styles.segmentLabel} color={selected ? primaryText : theme['c-750']}>
                    {pickLocaleText(choice.label)}
                  </Text>
                </SpringPressable>
              )
            })}
          </View>
        </View>

        <View style={[styles.group, styles.listGroup, cardStyle]}>
          {renderSwitchRow(t('home_auto_time_order'), t('home_auto_time_order_desc'), layout.autoTimeOrder, layout.setAutoTimeOrder)}
        </View>

        {layout.homeStyle != 'classic' && (
          <View style={[styles.group, styles.listGroup, cardStyle]}>
            {layout.homeStyle == 'seasonal' && renderSwitchRow(
              pickLocaleText({ zh_cn: '时令与天气氛围', zh_tw: '時令與天氣氛圍', en_us: 'Seasonal & Weather' }),
              pickLocaleText({
                zh_cn: '展示节气问候、实时天气、暖心提示与情境歌单',
                zh_tw: '顯示節氣問候、即時天氣、暖心提示與情境歌單',
                en_us: 'Show solar terms, live weather, warm notes, and mood mixes',
              }),
              layout.showSeasonal,
              layout.setShowSeasonal,
            )}
            {(layout.homeStyle == 'atmosphere' || layout.showSeasonal) && (
              <StaggerReveal
                index={0}
                distance={5}
                style={layout.homeStyle == 'seasonal' ? { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: divider } : undefined}
              >
                {renderSwitchRow(
                  pickLocaleText({ zh_cn: '动态气候特效', zh_tw: '動態氣候特效', en_us: 'Climate Effects' }),
                  pickLocaleText({
                    zh_cn: '开启飘雪、屋檐积雪、细雨等顶部微动效',
                    zh_tw: '開啟飄雪、屋簷積雪、細雨等頂部微動效',
                    en_us: 'Enable falling snow, snowdrifts, rain, and subtle particles',
                  }),
                  layout.weatherEffects,
                  layout.setWeatherEffects,
                )}
              </StaggerReveal>
            )}
          </View>
        )}

        {preferences && (
          <View style={[styles.group, styles.featuredGroup, cardStyle]}>
            <Text size={13} color={theme['c-650']} style={styles.groupHeading}>{t('home_section_featured')}</Text>
            <View style={styles.prefRow}>
              <Text size={14.5} style={styles.prefLabel}>{t('today_type')}</Text>
              <View style={[styles.segmentTrack, { backgroundColor: divider, borderRadius: radii.pill }]}>
                {featuredSorts.map(sort => {
                  const selected = preferences.sort == sort
                  return (
                    <SpringPressable
                      key={sort}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      scaleTo={0.96}
                      style={styles.segmentWrap}
                      contentStyle={[styles.segment, { borderRadius: radii.pill }, selected && { backgroundColor: accent }]}
                      onPress={() => { if (!selected) updatePref({ sort }) }}
                    >
                      <Text size={13.5} style={styles.segmentLabel} color={selected ? primaryText : theme['c-750']}>
                        {t(sort == 'hot' ? 'songlist_hot' : 'songlist_new')}
                      </Text>
                    </SpringPressable>
                  )
                })}
              </View>
            </View>
            <View style={[styles.prefRow, styles.prefRowSpaced]}>
              <Text size={14.5} style={styles.prefLabel}>{t('today_count')}</Text>
              <View style={[styles.segmentTrack, { backgroundColor: divider, borderRadius: radii.pill }]}>
                {featuredCounts.map(count => {
                  const selected = preferences.count == count
                  return (
                    <SpringPressable
                      key={count}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      scaleTo={0.96}
                      style={styles.segmentWrap}
                      contentStyle={[styles.segment, { borderRadius: radii.pill }, selected && { backgroundColor: accent }]}
                      onPress={() => { if (!selected) updatePref({ count }) }}
                    >
                      <Text size={13.5} style={styles.segmentLabel} color={selected ? primaryText : theme['c-750']}>
                        {t('today_count_value', { count })}
                      </Text>
                    </SpringPressable>
                  )
                })}
              </View>
            </View>
          </View>
        )}

        <View style={[styles.group, styles.listGroup, cardStyle]}>
          {layout.allSections.map(({ id, visible: shown }, index) => {
            const name = t(`home_section_${id}`)
            const last = index == layout.allSections.length - 1
            return (
              <View key={id} style={[styles.row, !last && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: divider }]}>
                <Text size={15.5} style={styles.copy} color={shown ? theme['c-font'] : theme['c-550']}>{name}</Text>
                {([-1, 1] as const).map(delta => {
                  const dest = index + delta
                  const disabled = dest < 0 || dest >= layout.allSections.length
                  return (
                    <SpringPressable
                      key={delta}
                      accessibilityRole="button"
                      accessibilityLabel={`${t('change_position_music_title', { name })} ${dest + 1}`}
                      importantForAccessibility={disabled ? 'no-hide-descendants' : 'auto'}
                      disabled={disabled}
                      contentStyle={styles.icon}
                      onPress={() => {
                        haptic.tick()
                        layout.moveSection(id, delta)
                      }}
                    >
                      <AppIcon name={delta < 0 ? 'chevron-up' : 'chevron-down'} size={20} color={disabled ? theme['c-250'] : theme['c-750']} />
                    </SpringPressable>
                  )
                })}
                <SpringPressable
                  accessibilityRole="switch"
                  accessibilityLabel={name}
                  accessibilityState={{ checked: shown }}
                  contentStyle={styles.icon}
                  onPress={() => {
                    haptic.tick()
                    layout.toggleSection(id)
                  }}
                >
                  <AppIcon name={shown ? 'eye' : 'eye-off'} size={20} color={shown ? accent : theme['c-550']} />
                </SpringPressable>
              </View>
            )
          })}
        </View>

        <SpringPressable
          accessibilityRole="button"
          contentStyle={styles.reset}
          onPress={() => {
            haptic.tick()
            layout.resetLayout()
          }}
        >
          <AppIcon name="undo" size={17} color={accent} />
          <Text size={14.5} color={accent} style={styles.label}>{t('home_edit_reset')}</Text>
        </SpringPressable>
      </ScrollView>
    </GlassSheet>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  group: { borderWidth: StyleSheet.hairlineWidth },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 },
  featuredGroup: { padding: 14, gap: 10 },
  groupHeading: { fontWeight: '600', letterSpacing: 0.2 },
  prefRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  prefRowSpaced: { marginTop: 2 },
  prefLabel: { fontWeight: '500' },
  styleTrack: { flexDirection: 'row', padding: 2.5, gap: 2 },
  segmentTrack: { flexDirection: 'row', padding: 2.5, gap: 2, minWidth: 164 },
  segmentWrap: { flex: 1 },
  segment: { minHeight: 32, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  segmentLabel: { fontWeight: '600' },
  listGroup: { paddingHorizontal: 14 },
  copy: { flex: 1, gap: 3 },
  label: { fontWeight: '600' },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 50 },
  icon: { width: 42, height: 46, alignItems: 'center', justifyContent: 'center' },
  reset: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 46, marginTop: 2, gap: 6 },
})
