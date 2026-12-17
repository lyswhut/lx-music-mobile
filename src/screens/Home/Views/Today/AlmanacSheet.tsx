import { useEffect, useRef, useState } from 'react'
import { ActivityIndicator, Keyboard, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassSheet, { type GlassSheetType } from '@/components/common/GlassSheet'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { type MoodScene, type SolarTermSnapshot, pickLocaleText, playMoodScene } from '@/core/solarTerms'
import { type CityOption, type HomeWeatherState, PRESET_CITIES, searchCities } from '@/core/weather'
import { haptic } from '@/utils/haptics'
import { setSpText } from '@/utils/pixelRatio'

interface Props {
  visible: boolean
  onClose: () => void
  snapshot: SolarTermSnapshot
  weatherState: HomeWeatherState
  primaryScene?: MoodScene
}

const seasons = {
  spring: { zh_cn: '春季', zh_tw: '春季', en_us: 'Spring' },
  summer: { zh_cn: '夏季', zh_tw: '夏季', en_us: 'Summer' },
  autumn: { zh_cn: '秋季', zh_tw: '秋季', en_us: 'Autumn' },
  winter: { zh_cn: '冬季', zh_tw: '冬季', en_us: 'Winter' },
}

const CityPicker = ({ weatherState }: Pick<Props, 'weatherState'>) => {
  const { theme, accent, primaryText, chipBg, divider, surface } = useGlassColors()
  const { customCity } = weatherState
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<CityOption[]>()
  const q = query.trim()
  const placeholder = pickLocaleText({ zh_cn: '搜索城市切换...', zh_tw: '搜尋城市切換...', en_us: 'Search city...' })

  useEffect(() => {
    setResults(undefined)
    if (!q) return
    let active = true
    const timer = setTimeout(() => {
      void searchCities(q).then(cities => { if (active) setResults(cities) })
    }, 350)
    return () => {
      clearTimeout(timer)
      active = false
    }
  }, [q])

  const select = (city?: CityOption) => {
    haptic.tick()
    Keyboard.dismiss()
    setQuery('')
    if (city) weatherState.selectCity(city)
    else weatherState.clearCustomCity()
  }

  return (
    <View style={styles.picker}>
      <View style={[styles.search, { backgroundColor: surface }]}>
        <AppIcon name="search" size={16} color={theme['c-550']} />
        <TextInput
          accessibilityLabel={placeholder}
          value={query}
          onChangeText={setQuery}
          placeholder={placeholder}
          placeholderTextColor={theme['c-550']}
          selectionColor={accent}
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          style={[styles.input, { color: theme['c-font'], fontSize: setSpText(14) }]}
        />
        {q.length > 0 && !results && <ActivityIndicator size={16} color={accent} />}
        {query.length > 0 && (
          <SpringPressable
            accessibilityRole="button"
            accessibilityLabel={pickLocaleText({ zh_cn: '清空搜索', zh_tw: '清除搜尋', en_us: 'Clear search' })}
            hitSlop={8}
            onPress={() => { setQuery('') }}
          >
            <AppIcon name="close" size={16} color={theme['c-650']} />
          </SpringPressable>
        )}
      </View>
      {q.length > 0 && results && (
        <View>
          {!results.length && (
            <Text size={13} color={theme['c-650']} accessibilityLiveRegion="polite">
              {pickLocaleText({
                zh_cn: '暂无结果，请检查城市名或网络连接',
                zh_tw: '暫無結果，請檢查城市名稱或網路連線',
                en_us: 'No results. Check the city name or your connection.',
              })}
            </Text>
          )}
          {results.map(city => (
            <SpringPressable
              key={`${city.lat},${city.lon}:${city.name}`}
              accessibilityRole="button"
              contentStyle={[styles.result, { borderBottomColor: divider }]}
              onPress={() => { select(city) }}
            >
              <MaterialIcons name="place" size={16} color={theme['c-650']} />
              <Text size={14} style={styles.flex}>{city.name}</Text>
              {city.admin && city.admin != city.name && <Text size={12.5} color={theme['c-650']} style={styles.region}>{city.admin}</Text>}
            </SpringPressable>
          ))}
        </View>
      )}
      <View style={styles.chips}>
        {customCity && (
          <SpringPressable accessibilityRole="button" onPress={() => { select() }} contentStyle={[styles.chip, { backgroundColor: chipBg }]}>
            <AppIcon name="pin" size={13} color={accent} />
            <Text size={12.5} color={accent} style={styles.label}>
              {pickLocaleText({ zh_cn: '自动定位', zh_tw: '自動定位', en_us: 'Auto' })}
            </Text>
          </SpringPressable>
        )}
        {PRESET_CITIES.map(city => {
          const selected = customCity?.lat == city.lat && customCity.lon == city.lon
          return (
            <SpringPressable
              key={city.name}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              contentStyle={[styles.chip, { backgroundColor: selected ? accent : chipBg }]}
              onPress={() => { select(city) }}
            >
              <Text size={12.5} style={styles.label} color={selected ? primaryText : theme['c-750']}>{city.name}</Text>
            </SpringPressable>
          )
        })}
      </View>
    </View>
  )
}

const WeatherCard = ({ weatherState }: Pick<Props, 'weatherState'>) => {
  const { theme, accent, surface, divider, hairline, radii } = useGlassColors()
  const { enabled, weather, loading, customCity } = weatherState
  const title = pickLocaleText({ zh_cn: '显示实时天气', zh_tw: '顯示即時天氣', en_us: 'Live Weather' })
  const feelsLike = pickLocaleText({ zh_cn: '体感', zh_tw: '體感', en_us: 'Feels like' })
  const humidity = pickLocaleText({ zh_cn: '湿度', zh_tw: '濕度', en_us: 'Humidity' })

  return (
    <View style={[styles.group, { backgroundColor: surface, borderColor: hairline, borderRadius: radii.card }]}>
      <View style={styles.setting}>
        <Text size={15.5} style={[styles.flex, styles.label]}>{title}</Text>
        <Switch
          accessibilityLabel={title}
          value={enabled}
          trackColor={{ true: accent }}
          onValueChange={value => {
            haptic.tick()
            weatherState.setEnabled(value)
          }}
        />
      </View>
      {enabled && (
        <View style={[styles.weather, { borderTopColor: divider }]}>
          <View style={styles.summary}>
            {weather ? (
              <>
                <MaterialIcons name={weather.icon} size={25} color={accent} />
                <View style={styles.reading}>
                  <Text size={14.5} style={styles.label}>{weather.city} · {pickLocaleText(weather.label)}</Text>
                  <Text size={12} color={theme['c-650']}>
                    {feelsLike} {Math.round(weather.apparentTemperature)}° · {humidity} {Math.round(weather.humidity)}%
                  </Text>
                </View>
                <Text size={24} style={styles.temp}>{Math.round(weather.temperature)}°</Text>
              </>
            ) : (
              <Text size={13} color={theme['c-650']} style={styles.flex}>
                {customCity && `${customCity.name} · `}
                {loading
                  ? pickLocaleText({ zh_cn: '正在获取天气', zh_tw: '正在取得天氣', en_us: 'Loading weather' })
                  : pickLocaleText({ zh_cn: '天气暂不可用', zh_tw: '暫時無法取得天氣', en_us: 'Weather unavailable' })}
              </Text>
            )}
            <SpringPressable
              accessibilityRole="button"
              accessibilityLabel={pickLocaleText({ zh_cn: '刷新天气', zh_tw: '重新整理天氣', en_us: 'Refresh weather' })}
              accessibilityState={{ busy: loading }}
              disabled={loading}
              hitSlop={5}
              contentStyle={[styles.refresh, { backgroundColor: surface }]}
              onPress={() => {
                haptic.tick()
                weatherState.refresh()
              }}
            >
              {loading ? <ActivityIndicator size={16} color={accent} /> : <AppIcon name="refresh" size={16} color={theme['c-650']} />}
            </SpringPressable>
          </View>
          <CityPicker weatherState={weatherState} />
        </View>
      )}
    </View>
  )
}

const MoodAction = ({ scene, tint, onSuccess }: { scene: MoodScene, tint: string, onSuccess: () => void }) => {
  const { hairline, specularTop, radii } = useGlassColors()
  const [loading, setLoading] = useState(false)
  const label = pickLocaleText({ zh_cn: '收听今日时令精选', zh_tw: '收聽今日時令精選', en_us: 'Listen to today\'s mood mix' })

  const play = async() => {
    haptic.confirm()
    setLoading(true)
    try {
      if (await playMoodScene(scene)) onSuccess()
    } finally {
      setLoading(false)
    }
  }

  return (
    <SpringPressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ busy: loading }}
      disabled={loading}
      scaleTo={0.98}
      contentStyle={[styles.action, { borderRadius: radii.pill, borderColor: hairline, borderTopColor: specularTop }]}
      onPress={play}
    >
      <Glass radius={radii.pill} variant="chip" />
      <View pointerEvents="none" style={[styles.wash, { backgroundColor: tint }]} />
      {loading ? <ActivityIndicator size={18} color={tint} /> : <AppIcon name="wave" size={18} color={tint} />}
      <Text size={14.5} style={[styles.label, styles.actionLabel]}>{label}</Text>
    </SpringPressable>
  )
}

const Almanac = ({ onClose, snapshot, weatherState, primaryScene }: Omit<Props, 'visible'>) => {
  const sheet = useRef<GlassSheetType>(null)
  const { theme, chipBg, surface, hairline, specularTop, radii } = useGlassColors()

  const { current, festival, daysUntilNext } = snapshot
  const occasion = festival ?? current
  const tint = theme.isDark ? occasion.accentDark : occasion.accentLight
  // Match the UTC+8 calendar day used by getSolarTermSnapshot.
  const date = new Date(snapshot.date.getTime() + 8 * 3600000).toISOString().slice(0, 10).replace(/-/g, '.')
  const next = pickLocaleText(snapshot.next.name)
  const countdown = snapshot.isTermDay
    ? pickLocaleText({ zh_cn: '今日节气', zh_tw: '今日節氣', en_us: 'Solar term today' })
    : pickLocaleText({
      zh_cn: `距${next} ${daysUntilNext} 天`,
      zh_tw: `距${next} ${daysUntilNext} 天`,
      en_us: `${daysUntilNext} ${daysUntilNext == 1 ? 'day' : 'days'} until ${next}`,
    })

  return (
    <GlassSheet
      ref={sheet}
      title={pickLocaleText({ zh_cn: '今日时令笺', zh_tw: '今日時令箋', en_us: 'Seasonal Almanac' })}
      onClose={onClose}
    >
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <View style={[styles.card, { borderRadius: radii.card, borderColor: hairline, borderTopColor: specularTop }]}>
          <View pointerEvents="none" style={[styles.wash, { backgroundColor: tint }]} />
          <View style={styles.eyebrow}>
            <Text size={12} color={theme['c-650']} style={styles.date}>
              {pickLocaleText(seasons[current.season])} · {date}
            </Text>
            <View style={[styles.badge, { backgroundColor: chipBg }]}>
              <Text size={11.5} color={tint} style={styles.label}>{countdown}</Text>
            </View>
          </View>
          <View style={styles.heading}>
            <Text accessibilityRole="header" size={26} style={styles.title}>{pickLocaleText(occasion.name)}</Text>
            {festival && (
              <View style={[styles.badge, { backgroundColor: surface }]}>
                <Text size={12} color={theme['c-650']}>
                  {pickLocaleText({ zh_cn: '节气', zh_tw: '節氣', en_us: 'Solar term' })} · {pickLocaleText(current.name)}
                </Text>
              </View>
            )}
          </View>
          <Text size={14} color={theme['c-750']}>{pickLocaleText(occasion.tagline)}</Text>
          <Text size={12.5} color={theme['c-650']}>{pickLocaleText(current.phenology)}</Text>
          {primaryScene && <MoodAction scene={primaryScene} tint={tint} onSuccess={() => { sheet.current?.dismiss() }} />}
        </View>
        <WeatherCard weatherState={weatherState} />
      </ScrollView>
    </GlassSheet>
  )
}

export default ({ visible, ...props }: Props) => {
  if (!visible) return null
  return <Almanac {...props} />
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingBottom: 16, gap: 12 },
  flex: { flex: 1 },
  label: { fontWeight: '600' },
  card: { padding: 16, gap: 8, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth },
  wash: { ...StyleSheet.absoluteFillObject, opacity: 0.1 },
  eyebrow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 6 },
  date: { fontWeight: '600', fontVariant: ['tabular-nums'], letterSpacing: 0.2 },
  badge: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: 12, maxWidth: '100%' },
  heading: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8, marginTop: 4 },
  title: { fontWeight: '700', letterSpacing: -0.5, flexShrink: 1 },
  action: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 44,
    paddingHorizontal: 12,
    marginTop: 8,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
  },
  actionLabel: { flexShrink: 1, textAlign: 'center' },
  group: { paddingHorizontal: 14, borderWidth: StyleSheet.hairlineWidth },
  setting: { flexDirection: 'row', alignItems: 'center', minHeight: 54, gap: 12 },
  weather: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: 14, gap: 14 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 40 },
  reading: { flex: 1, gap: 3 },
  temp: { fontVariant: ['tabular-nums'], fontWeight: '600', letterSpacing: -0.5 },
  refresh: { width: 32, height: 32, borderRadius: 16, justifyContent: 'center', alignItems: 'center' },
  picker: { gap: 10 },
  search: { flexDirection: 'row', alignItems: 'center', borderRadius: 11, paddingHorizontal: 11, gap: 7 },
  input: { flex: 1, minHeight: 38, padding: 0 },
  result: { flexDirection: 'row', alignItems: 'center', minHeight: 42, gap: 8, borderBottomWidth: StyleSheet.hairlineWidth },
  region: { maxWidth: '45%', textAlign: 'right' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  chip: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 30, paddingHorizontal: 11, borderRadius: 15 },
})
