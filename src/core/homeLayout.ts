import { useEffect, useState, useSyncExternalStore } from 'react'
import AsyncStorage from '@/plugins/accountStorage'
import { updateSetting } from '@/core/common'
import { useSettingValue } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { toast } from '@/utils/tools'

const sections = ['continue', 'daily', 'timemachine', 'recent', 'featured', 'newReleases'] as const
export type HomeSectionId = typeof sections[number]
export type HomeStyle = 'seasonal' | 'atmosphere' | 'classic'
export type DayPeriod = 'morning' | 'afternoon' | 'dusk' | 'night'

export const getDayPeriod = (date = new Date()): DayPeriod => {
  const hour = date.getHours()
  if (hour < 5 || hour >= 21) return 'night'
  if (hour < 12) return 'morning'
  return hour < 17 ? 'afternoon' : 'dusk'
}

type Gradient = [string, string]
const gradients: Record<DayPeriod, { light: Gradient, dark: Gradient }> = {
  morning: { light: ['#FFF1D9', '#E1F1F0'], dark: ['#392A21', '#182C30'] },
  afternoon: { light: ['#DAF1FA', '#E4F4E8'], dark: ['#193144', '#172E27'] },
  dusk: { light: ['#FFDDCC', '#EDDEF2'], dark: ['#44242B', '#292039'] },
  night: { light: ['#DCE1F9', '#EBE5F5'], dark: ['#171D38', '#20182D'] },
}

// Local MMDD for Spring Festival, Mid-Autumn and winter solstice (HKO calendar).
// Keep the dates offline without relying on lunar calendar support in the JS engine.
const festivals: Record<number, number[]> = {
  2023: [122, 929, 1222],
  2024: [210, 917, 1221],
  2025: [129, 1006, 1221],
  2026: [217, 925, 1222],
  2027: [206, 915, 1222],
  2028: [126, 1003, 1221],
  2029: [213, 922, 1221],
  2030: [203, 912, 1222],
  2031: [123, 1001, 1222],
  2032: [211, 919, 1221],
  2033: [131, 908, 1221],
  2034: [219, 927, 1222],
  2035: [208, 916, 1222],
  2036: [128, 1004, 1221],
  2037: [215, 924, 1221],
  2038: [204, 913, 1222],
  2039: [124, 1002, 1222],
  2040: [212, 920, 1221],
  2041: [201, 910, 1221],
  2042: [122, 928, 1222],
}

const seasonalKey = (date: Date) => {
  const day = (date.getMonth() + 1) * 100 + date.getDate()
  if (day == 101) return 'seasonal_new_year'
  if (day == 1225) return 'seasonal_christmas'
  const dates = festivals[date.getFullYear()]
  if (day == dates?.[0]) return 'seasonal_spring_festival'
  if (day == dates?.[1]) return 'seasonal_mid_autumn'
  if (day == dates?.[2]) return 'seasonal_winter_solstice'
}

export const getAtmosphereTheme = (period: DayPeriod, isDark: boolean) => ({
  colors: gradients[period][isDark ? 'dark' : 'light'],
  greetingKey: 'greeting_' + period,
  subtitleKey: 'greeting_sub_' + period,
  seasonalKey: seasonalKey(new Date()),
})

const priorities: Record<DayPeriod, HomeSectionId[]> = {
  morning: ['daily'],
  afternoon: ['continue', 'featured'],
  dusk: [],
  night: ['timemachine', 'recent'],
}

const isSection = (id: string): id is HomeSectionId => sections.some(section => section == id)
const orderedSections = (order: string[]) => [...new Set([...order.filter(isSection), ...sections])]

// The shared settings merger only persists primitives. Publish both arrays like custom EQ bands.
const layoutKey = 'home.layout'
type Layout = Pick<LX.AppSetting, 'home.sectionOrder' | 'home.hiddenSections'>
const publish = (layout: Layout) => {
  settingState.setting = { ...settingState.setting, ...layout }
  global.state_event.configUpdated(['home.sectionOrder', 'home.hiddenSections'], layout)
}

const homeStyles = ['seasonal', 'atmosphere', 'classic'] as const
const isHomeStyle = (value: unknown): value is HomeStyle => homeStyles.some(item => item == value)

const atmosphereKey = 'home.atmosphere.pref'
export interface Atmosphere {
  homeStyle: HomeStyle
  showSeasonal: boolean
  weatherEffects: boolean
}
const defaultAtmosphere: Atmosphere = { homeStyle: 'seasonal', showSeasonal: true, weatherEffects: true }
const atmosphereListeners = new Set<() => void>()
let atmosphere = defaultAtmosphere
// Until the first read finishes, only override the fields the user has touched.
let pendingAtmosphere: Partial<Atmosphere> | null = {}

const subscribeAtmosphere = (notify: () => void) => {
  atmosphereListeners.add(notify)
  return () => { atmosphereListeners.delete(notify) }
}

const publishAtmosphere = (next: Atmosphere) => {
  atmosphere = next
  atmosphereListeners.forEach(notify => { notify() })
}

const persistAtmosphere = () => {
  void AsyncStorage.setItem(atmosphereKey, JSON.stringify(atmosphere)).catch(() => { toast(global.i18n.t('today_save_error')) })
}

const restoreAtmosphere = async() => {
  try {
    const value = await AsyncStorage.getItem(atmosphereKey)
    if (value == null) return
    const saved = JSON.parse(value) as Partial<Atmosphere>
    const showSeasonal = typeof saved.showSeasonal == 'boolean' ? saved.showSeasonal : defaultAtmosphere.showSeasonal
    const weatherEffects = typeof saved.weatherEffects == 'boolean' ? saved.weatherEffects : defaultAtmosphere.weatherEffects
    const homeStyle = isHomeStyle(saved.homeStyle) ? saved.homeStyle : defaultAtmosphere.homeStyle
    publishAtmosphere({ homeStyle, showSeasonal, weatherEffects, ...pendingAtmosphere })
  } catch {
    toast(global.i18n.t('today_pref_error'))
  } finally {
    if (pendingAtmosphere && Object.keys(pendingAtmosphere).length) persistAtmosphere()
    pendingAtmosphere = null
  }
}

const saveAtmosphere = (patch: Partial<Atmosphere>) => {
  publishAtmosphere({ ...atmosphere, ...patch })
  if (pendingAtmosphere) Object.assign(pendingAtmosphere, patch)
  else persistAtmosphere()
}

const setHomeStyle = (value: HomeStyle) => { saveAtmosphere({ homeStyle: value }) }
const setShowSeasonal = (value: boolean) => { saveAtmosphere({ showSeasonal: value }) }
const setWeatherEffects = (value: boolean) => { saveAtmosphere({ weatherEffects: value }) }

let restored: Promise<void> | undefined
const restoreLayout = async() => {
  const initial = settingState.setting
  await AsyncStorage.getItem(layoutKey).then(value => {
    const current = settingState.setting
    if (value == null || current['home.sectionOrder'] !== initial['home.sectionOrder'] ||
        current['home.hiddenSections'] !== initial['home.hiddenSections']) return
    const layout: Layout = JSON.parse(value)
    const order = layout['home.sectionOrder']
    const hidden = layout['home.hiddenSections']
    if (!Array.isArray(order) || !Array.isArray(hidden)) throw new Error('Invalid home layout')
    publish({ 'home.sectionOrder': orderedSections(order), 'home.hiddenSections': hidden.filter(isSection) })
  }).catch(() => { toast(global.i18n.t('today_pref_error')) })
}

const restoreHome = async() => {
  await Promise.all([restoreAtmosphere(), restoreLayout()])
}

export const readAtmosphere = async() => {
  restored ??= restoreHome()
  await restored
  return atmosphere
}

export const replaceAtmosphere = async(next: Atmosphere) => {
  await AsyncStorage.setItem(atmosphereKey, JSON.stringify(next))
  publishAtmosphere(next)
}

export const persistLayout = async(layout: Layout) => AsyncStorage.setItem(layoutKey, JSON.stringify(layout))

const saveLayout = (order: string[], hidden: string[]) => {
  const layout = { 'home.sectionOrder': order, 'home.hiddenSections': hidden }
  publish(layout)
  void persistLayout(layout).catch(() => { toast(global.i18n.t('today_save_error')) })
}

const moveSection = (id: HomeSectionId, delta: -1 | 1) => {
  const order = orderedSections(settingState.setting['home.sectionOrder'])
  const index = order.indexOf(id)
  const next = index + delta
  if (next < 0 || next >= order.length) return
  order[index] = order[next]
  order[next] = id
  saveLayout(order, settingState.setting['home.hiddenSections'])
}

const toggleSection = (id: HomeSectionId) => {
  const hidden = settingState.setting['home.hiddenSections']
  saveLayout(settingState.setting['home.sectionOrder'], hidden.includes(id) ? hidden.filter(item => item != id) : [...hidden, id])
}

const setAutoTimeOrder = (value: boolean) => { updateSetting({ 'home.autoTimeOrder': value }) }
const defaultHidden: HomeSectionId[] = ['continue']
const resetLayout = () => {
  saveLayout([...sections], [...defaultHidden])
  setAutoTimeOrder(false)
  saveAtmosphere(defaultAtmosphere)
}

export const useHomeLayout = () => {
  const order = useSettingValue('home.sectionOrder')
  const hidden = useSettingValue('home.hiddenSections')
  const autoTimeOrder = useSettingValue('home.autoTimeOrder')
  const { homeStyle, showSeasonal, weatherEffects } = useSyncExternalStore(subscribeAtmosphere, () => atmosphere)
  useEffect(() => { void readAtmosphere() }, [])

  // Refresh at the next period boundary or midnight, even if the home screen stays open.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const nextHour = [5, 12, 17, 21, 24].find(hour => hour > now.getHours())!
    const next = new Date(now).setHours(nextHour, 0, 0, 0)
    const timer = setTimeout(() => { setNow(new Date()) }, next - Date.now())
    return () => { clearTimeout(timer) }
  }, [now])

  const manual = orderedSections(order)
  const priority = autoTimeOrder ? priorities[getDayPeriod(now)] : []
  const orderedVisible = [...new Set([...priority, ...manual])].filter(id => !hidden.includes(id))
  const allSections = manual.map(id => ({ id, visible: !hidden.includes(id) }))
  return {
    orderedVisible,
    allSections,
    autoTimeOrder,
    homeStyle,
    showSeasonal,
    weatherEffects,
    moveSection,
    toggleSection,
    setAutoTimeOrder,
    setHomeStyle,
    setShowSeasonal,
    setWeatherEffects,
    resetLayout,
  }
}
