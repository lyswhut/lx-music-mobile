import { useEffect, useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { getData, saveData } from '@/plugins/storage'
import { log } from '@/utils/log'
import { type LocalizedText, type WeatherKind } from './solarTerms'

export interface CityOption {
  name: string
  lat: number
  lon: number
  admin?: string
}

export interface WeatherData {
  city: string
  temperature: number
  apparentTemperature: number
  humidity: number
  windSpeed: number
  isDay: boolean
  code: number
  kind: WeatherKind
  label: LocalizedText
  icon: string
  updatedAt: number
}

export interface HomeWeatherState {
  weather: WeatherData | null
  loading: boolean
  enabled: boolean
  customCity: CityOption | null
  setEnabled: (enabled: boolean) => void
  selectCity: (city: CityOption) => void
  clearCustomCity: () => void
  refresh: () => void
}

export const PRESET_CITIES: CityOption[] = [
  { name: '北京', lat: 39.9042, lon: 116.4074 },
  { name: '上海', lat: 31.2304, lon: 121.4737 },
  { name: '广州', lat: 23.1291, lon: 113.2644 },
  { name: '深圳', lat: 22.5431, lon: 114.0579 },
  { name: '杭州', lat: 30.2741, lon: 120.1551 },
  { name: '成都', lat: 30.5728, lon: 104.0668 },
  { name: '南京', lat: 32.0603, lon: 118.7969 },
  { name: '武汉', lat: 30.5928, lon: 114.3055 },
  { name: '西安', lat: 34.3416, lon: 108.9398 },
  { name: '重庆', lat: 29.563, lon: 106.5516 },
]

const prefKey = 'home.weather.pref'
const cacheKey = 'home.weather.cache'
const cacheTTL = 45 * 60 * 1000

interface Preference {
  enabled: boolean
  city?: CityOption | null
}

interface CurrentWeather {
  temperature_2m: number
  apparent_temperature: number
  relative_humidity_2m: number
  wind_speed_10m: number
  weather_code: number
  is_day: number
}

interface WeatherCache {
  key: string
  city: string
  current: CurrentWeather
  updatedAt: number
}

async function fetchJsonWithTimeout<T>(url: string, timeoutMs = 5000): Promise<T> {
  const controller = typeof AbortController == 'function' ? new AbortController() : undefined
  let timer: ReturnType<typeof setTimeout>
  // Some RN fetch implementations ignore the signal even when AbortController exists.
  const timeout = new Promise<never>((_resolve, reject) => {
    timer = setTimeout(() => {
      controller?.abort()
      reject(new Error('Weather request timed out'))
    }, timeoutMs)
  })
  try {
    const request = fetch(url, { signal: controller?.signal }).then(async response => {
      if (!response.ok) throw new Error(`Weather HTTP ${response.status}`)
      return await response.json() as T
    })
    return await Promise.race([request, timeout])
  } finally {
    clearTimeout(timer!)
  }
}

const validCity = ({ name, lat, lon, admin }: CityOption) =>
  typeof name == 'string' && name.trim().length > 0 && (admin == null || typeof admin == 'string') &&
  Number.isFinite(lat) && Math.abs(lat) <= 90 && Number.isFinite(lon) && Math.abs(lon) <= 180

interface SearchResult {
  name: string
  latitude: number
  longitude: number
  admin1?: string
  country?: string
}

export async function searchCities(query: string): Promise<CityOption[]> {
  const q = query.trim()
  if (!q) return []
  const url = `https://geocoding-api.open-meteo.com/v1/search?name=${encodeURIComponent(q)}&count=6&language=zh&format=json`
  try {
    const { results } = await fetchJsonWithTimeout<{ results?: SearchResult[] }>(url)
    if (!Array.isArray(results)) return []
    return results.map(({ name, latitude, longitude, admin1, country }) => ({
      name, lat: latitude, lon: longitude, admin: admin1 ?? country,
    })).filter(validCity)
  } catch {
    return []
  }
}

interface IpLocation {
  city: string
  latitude: number
  longitude: number
  success?: boolean
}

let ipCity: CityOption | null = null
const coordinate = (value: number | string) => {
  if (typeof value == 'number') return value
  return value.trim() ? Number(value) : NaN
}

const resolveIpCity = async(token: symbol): Promise<CityOption | null> => {
  if (ipCity) return ipCity
  const primary = await fetchJsonWithTimeout<IpLocation>('https://ipwho.is/').catch(() => null)
  if (token != request) return null
  if (primary && primary.success !== false) {
    const city = { name: primary.city, lat: primary.latitude, lon: primary.longitude }
    if (validCity(city)) return city
  }
  const geo = await fetchJsonWithTimeout<{ city: string, latitude: string, longitude: string }>('https://get.geojs.io/v1/ip/geo.json')
  const city = { name: geo.city, lat: coordinate(geo.latitude), lon: coordinate(geo.longitude) }
  if (!validCity(city)) throw new Error('Invalid IP city')
  return city
}

// Group WMO codes by the description shown on the home screen.
const conditions: Record<number, Pick<WeatherData, 'kind' | 'icon' | 'label'>> = {}
const condition = (codes: number[], kind: WeatherKind, icon: string, zh_cn: string, zh_tw: string, en_us: string) => {
  const value = { kind, icon, label: { zh_cn, zh_tw, en_us } }
  for (const code of codes) conditions[code] = value
  return value
}

condition([0, 1], 'clear', 'wb-sunny', '晴', '晴', 'Clear')
condition([2], 'cloudy', 'filter-drama', '多云', '多雲', 'Partly cloudy')
condition([3], 'cloudy', 'cloud', '阴', '陰', 'Overcast')
condition([4, 5], 'fog', 'foggy', '霾', '霾', 'Haze')
condition([6, 7, 8, 9, 30, 31, 32, 33, 34, 35], 'wind', 'air', '风沙', '風沙', 'Dust')
condition([10, 11, 12, 28, 40, 41, 42, 43, 44, 45, 46, 47, 48, 49], 'fog', 'foggy', '雾', '霧', 'Fog')
const windy = condition([18, 19], 'wind', 'air', '大风', '強風', 'Windy')
condition([20, 50, 51, 52, 53, 54, 55], 'rain', 'grain', '毛毛雨', '毛毛雨', 'Drizzle')
condition([24, 56, 57, 66, 67], 'rain', 'water-drop', '冻雨', '凍雨', 'Freezing rain')
condition([14, 15, 16, 21, 58, 59, 60, 61, 91], 'rain', 'water-drop', '小雨', '小雨', 'Light rain')
condition([62, 63, 92], 'rain', 'water-drop', '中雨', '中雨', 'Rain')
condition([64, 65], 'rain', 'water-drop', '大雨', '大雨', 'Heavy rain')
condition([25, 80, 81, 82], 'rain', 'water-drop', '阵雨', '陣雨', 'Showers')
condition([23, 68, 69, 83, 84, 93, 94], 'snow', 'ac-unit', '雨夹雪', '雨夾雪', 'Sleet')
condition([22, 70, 71], 'snow', 'ac-unit', '小雪', '小雪', 'Light snow')
condition([72, 73], 'snow', 'ac-unit', '中雪', '中雪', 'Snow')
condition([36, 37, 38, 39, 74, 75], 'snow', 'ac-unit', '大雪', '大雪', 'Heavy snow')
condition([76, 77, 78, 79], 'snow', 'ac-unit', '雪粒', '雪粒', 'Snow grains')
condition([26, 85, 86], 'snow', 'ac-unit', '阵雪', '陣雪', 'Snow showers')
condition([27, 87, 88, 89, 90], 'storm', 'thunderstorm', '冰雹', '冰雹', 'Hail')
condition([13, 17, 29, 95, 97, 98], 'storm', 'thunderstorm', '雷阵雨', '雷陣雨', 'Thunderstorms')
condition([96, 99], 'storm', 'thunderstorm', '雷雨伴冰雹', '雷雨伴冰雹', 'Storm with hail')

const toWeather = ({ city, current, updatedAt }: WeatherCache): WeatherData => {
  const {
    temperature_2m: temperature,
    apparent_temperature: apparentTemperature,
    relative_humidity_2m: humidity,
    wind_speed_10m: windSpeed,
    weather_code: code,
    is_day: day,
  } = current
  if (typeof city != 'string' || !city.trim() || ![temperature, apparentTemperature, humidity, windSpeed, updatedAt].every(Number.isFinite) ||
      humidity < 0 || humidity > 100 || windSpeed < 0 ||
      !Number.isInteger(code) || code < 0 || code > 99 || (day !== 0 && day !== 1)) {
    throw new Error('Invalid weather data')
  }
  const isDay = day == 1
  const summary = code <= 3 && windSpeed >= 32 ? windy : conditions[code]
  const icon = summary.kind == 'clear' && !isDay ? 'nights-stay' : summary.icon
  return { city, temperature, apparentTemperature, humidity, windSpeed, code, isDay, updatedAt, ...summary, icon }
}

const cityKey = (city: CityOption | null) => city ? `${city.lat},${city.lon}:${city.name}` : 'auto'
const listeners = new Set<() => void>()
let cache: { key: string, weather: WeatherData } | null = null
let preference: Partial<Preference> = {}
let restored = false
let restoring: Promise<void> | undefined
let pending = Promise.resolve()
let connectedCallers = 0
let request: symbol | undefined

const persist = (key: string, value: Preference | WeatherCache) => {
  pending = pending.then(async() => saveData(key, value)).catch(() => { log.warn('Unable to save', key) })
}

const actions = {
  setEnabled: (enabled: boolean) => { updatePreference({ enabled }) },
  selectCity: (city: CityOption) => { updatePreference({ city }) },
  clearCustomCity: () => { updatePreference({ city: null }) },
  refresh: () => { void fetchWeather(true) },
}

const getState = (): HomeWeatherState => {
  const enabled = preference.enabled ?? true
  const customCity = preference.city ?? null
  return {
    enabled,
    customCity,
    weather: enabled && cache?.key === cityKey(customCity) ? cache.weather : null,
    loading: request != null,
    ...actions,
  }
}

let snapshot = getState()
const publish = () => {
  snapshot = getState()
  listeners.forEach(listener => { listener() })
}

const fetchWeather = async(force = false) => {
  if (!restored || !connectedCallers || !snapshot.enabled || request) return
  const { weather, customCity } = snapshot
  if (!force && weather) {
    const age = Date.now() - weather.updatedAt
    if (age >= 0 && age < cacheTTL) return
  }
  const token = Symbol('weather')
  request = token
  publish()
  try {
    const city = customCity ?? await resolveIpCity(token)
    if (token != request || !city) return
    if (!customCity) ipCity = city
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lon}&current=temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m,is_day&timezone=auto`
    const { current } = await fetchJsonWithTimeout<{ current: CurrentWeather }>(url)
    if (token != request) return
    const entry = { key: cityKey(customCity), city: city.name, current, updatedAt: Date.now() }
    cache = { key: entry.key, weather: toWeather(entry) }
    persist(cacheKey, entry)
  } catch {
    if (token == request) log.warn('Weather unavailable, keeping last reading')
  } finally {
    if (token == request) {
      request = undefined
      publish()
    }
  }
}

const updatePreference = (changes: Partial<Preference>) => {
  preference = { ...preference, ...changes }
  request = undefined
  publish()
  if (!restored) return
  persist(prefKey, { enabled: snapshot.enabled, city: snapshot.customCity })
  void fetchWeather(true)
}

const restore = async() => {
  const [pref, saved] = await Promise.all([
    getData<Preference>(prefKey).catch(() => ({ enabled: false, city: null })),
    getData<WeatherCache>(cacheKey).then(entry => entry && { key: entry.key, weather: toWeather(entry) }).catch(() => null),
  ])
  // Never start an IP lookup if a saved opt-out or custom location could not be read.
  const valid = pref == null || (typeof pref.enabled == 'boolean' && (pref.city == null || validCity(pref.city)))
  const changed = Object.keys(preference).length > 0
  preference = { ...(valid ? pref : { enabled: false }), ...preference }
  cache = saved
  restored = true
  publish()
  if (changed) persist(prefKey, { enabled: snapshot.enabled, city: snapshot.customCity })
  void fetchWeather(changed)
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  restoring ??= restore()
  return () => { listeners.delete(listener) }
}

export function useHomeWeather(connected: boolean): HomeWeatherState {
  const state = useSyncExternalStore(subscribe, () => snapshot)
  useEffect(() => {
    if (!connected) return
    connectedCallers++
    void fetchWeather()
    const subscription = AppState.addEventListener('change', status => {
      if (status == 'active') void fetchWeather()
    })
    return () => {
      subscription.remove()
      connectedCallers--
      if (!connectedCallers && request) {
        request = undefined
        publish()
      }
    }
  }, [connected])
  useEffect(() => {
    if (!connected || !state.weather) return
    const remaining = state.weather.updatedAt + cacheTTL - Date.now()
    if (remaining <= 0) return
    const timer = setTimeout(() => {
      if (AppState.currentState == 'active') void fetchWeather()
    }, remaining)
    return () => { clearTimeout(timer) }
  }, [connected, state.weather])
  return state
}
