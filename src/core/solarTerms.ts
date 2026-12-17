import { LIST_IDS } from '@/config/constant'
import { type DayPeriod } from '@/core/homeLayout'
import { setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import { getListDetail } from '@/core/songlist'
import { type ListInfoItem } from '@/store/songlist/state'
import { toNewMusicInfo } from '@/utils'
import musicSdk from '@/utils/musicSdk'
import { toast } from '@/utils/tools'

export type LocaleKey = 'zh_cn' | 'zh_tw' | 'en_us'
export type SeasonKind = 'spring' | 'summer' | 'autumn' | 'winter'
export type ParticleKind = 'sunbeam' | 'rain' | 'snow' | 'petal' | 'leaf' | 'stars' | 'mist'
export type WeatherKind = 'clear' | 'cloudy' | 'rain' | 'snow' | 'fog' | 'wind' | 'storm'

export interface LocalizedText {
  zh_cn: string
  zh_tw: string
  en_us: string
}

export interface SolarTermInfo {
  id: string
  index: number
  name: LocalizedText
  season: SeasonKind
  tagline: LocalizedText
  phenology: LocalizedText
  accentLight: string
  accentDark: string
  particle: ParticleKind
  query: string
}

export interface FestivalInfo {
  id: string
  name: LocalizedText
  tagline: LocalizedText
  accentLight: string
  accentDark: string
  particle: ParticleKind
  query: string
}

export interface SolarTermSnapshot {
  date: Date
  current: SolarTermInfo
  dayInTerm: number
  isTermDay: boolean
  next: SolarTermInfo
  daysUntilNext: number
  festival?: FestivalInfo
  stampText?: LocalizedText
}

export interface MoodScene {
  id: string
  label: LocalizedText
  icon: string
  query: string
  accent?: string
}

const text = (zh_cn: string, zh_tw: string, en_us: string): LocalizedText => ({ zh_cn, zh_tw, en_us })

export const pickLocaleText = (text: LocalizedText, locale?: string): string => {
  const key = locale ?? global.i18n?.locale
  return key == 'zh_tw' || key == 'en_us' ? text[key] : text.zh_cn
}

// 三候按《月令七十二候集解》的次序排列。
const terms: SolarTermInfo[] = [
  {
    id: 'xiaohan',
    index: 0,
    name: text('小寒', '小寒', 'Minor Cold'),
    season: 'winter',
    tagline: text('窗上结霜，炉边听弦乐', '窗上結霜，爐邊聽弦樂', 'Frost on the glass, strings by the fire'),
    phenology: text('雁北乡 · 鹊始巢 · 雉始雊', '雁北鄉 · 鵲始巢 · 雉始雊', 'Geese turn north · Magpies start nesting · Pheasants call'),
    accentLight: '#526E84',
    accentDark: '#A6C2D6',
    particle: 'snow',
    query: '冬日 温暖 弦乐',
  },
  {
    id: 'dahan',
    index: 1,
    name: text('大寒', '大寒', 'Major Cold'),
    season: 'winter',
    tagline: text('岁暮天寒，老歌正暖', '歲暮天寒，老歌正暖', 'Old songs warm the coldest days'),
    phenology: text('鸡始乳 · 征鸟厉疾 · 水泽腹坚', '雞始乳 · 征鳥厲疾 · 水澤腹堅', 'Hens begin to brood · Hawks hunt swiftly · Ice thickens on ponds'),
    accentLight: '#596380',
    accentDark: '#B0BAD8',
    particle: 'mist',
    query: '冬天 怀旧 老歌',
  },
  {
    id: 'lichun',
    index: 2,
    name: text('立春', '立春', 'Beginning of Spring'),
    season: 'spring',
    tagline: text('东风一吹，新曲发芽', '東風一吹，新曲發芽', 'New tunes stir in the east wind'),
    phenology: text('东风解冻 · 蛰虫始振 · 鱼陟负冰', '東風解凍 · 蟄蟲始振 · 魚陟負冰', 'East winds bring a thaw · Insects stir · Fish rise beneath the ice'),
    accentLight: '#55795F',
    accentDark: '#A3CBAA',
    particle: 'petal',
    query: '春日 清新 民谣',
  },
  {
    id: 'yushui',
    index: 3,
    name: text('雨水', '雨水', 'Rain Water'),
    season: 'spring',
    tagline: text('檐雨滴答，琴声相和', '簷雨滴答，琴聲相和', 'Piano notes answer the rain on the eaves'),
    phenology: text('獭祭鱼 · 候雁北 · 草木萌动', '獺祭魚 · 候雁北 · 草木萌動', 'Otters lay out fish · Wild geese fly north · Green shoots emerge'),
    accentLight: '#46787D',
    accentDark: '#92C8CB',
    particle: 'rain',
    query: '春雨 钢琴曲',
  },
  {
    id: 'jingzhe',
    index: 4,
    name: text('惊蛰', '驚蟄', 'Awakening of Insects'),
    season: 'spring',
    tagline: text('春雷乍响，鼓点也醒了', '春雷乍響，鼓點也醒了', 'Spring thunder wakes the drums'),
    phenology: text('桃始华 · 仓庚鸣 · 鹰化为鸠', '桃始華 · 倉庚鳴 · 鷹化為鳩', 'Peaches bloom · Orioles sing · Hawks turn into doves'),
    accentLight: '#62784D',
    accentDark: '#B3CB95',
    particle: 'rain',
    query: '春天 鼓点 独立摇滚',
  },
  {
    id: 'chunfen',
    index: 5,
    name: text('春分', '春分', 'Spring Equinox'),
    season: 'spring',
    tagline: text('昼夜平分，听一首对唱', '晝夜平分，聽一首對唱', 'A duet for equal day and night'),
    phenology: text('玄鸟至 · 雷乃发声 · 始电', '玄鳥至 · 雷乃發聲 · 始電', 'Swallows arrive · Thunder rolls · Lightning first flashes'),
    accentLight: '#9C616C',
    accentDark: '#E0A7B1',
    particle: 'petal',
    query: '春日 甜蜜 对唱',
  },
  {
    id: 'qingming',
    index: 6,
    name: text('清明', '清明', 'Pure Brightness'),
    season: 'spring',
    tagline: text('柳色新，笛声过小桥', '柳色新，笛聲過小橋', 'A flute drifts across the willow bridge'),
    phenology: text('桐始华 · 田鼠化为鴽 · 虹始见', '桐始華 · 田鼠化為鴽 · 虹始見', 'Paulownias bloom · Field mice turn into quails · Rainbows appear'),
    accentLight: '#4E796E',
    accentDark: '#97C8B8',
    particle: 'mist',
    query: '江南 春色 竹笛',
  },
  {
    id: 'guyu',
    index: 7,
    name: text('谷雨', '穀雨', 'Grain Rain'),
    season: 'spring',
    tagline: text('新茶初沏，雨里听琴', '新茶初沏，雨裡聽琴', 'Fresh tea and guqin in the rain'),
    phenology: text('萍始生 · 鸣鸠拂其羽 · 戴胜降于桑', '萍始生 · 鳴鳩拂其羽 · 戴勝降於桑', 'Duckweed sprouts · Doves preen · Hoopoes alight on mulberries'),
    accentLight: '#597857',
    accentDark: '#AACAA3',
    particle: 'rain',
    query: '茶香 古琴 雨声',
  },
  {
    id: 'lixia',
    index: 8,
    name: text('立夏', '立夏', 'Beginning of Summer'),
    season: 'summer',
    tagline: text('绿荫初浓，吉他正清亮', '綠蔭初濃，吉他正清亮', 'Bright guitar under a canopy of green'),
    phenology: text('蝼蝈鸣 · 蚯蚓出 · 王瓜生', '螻蟈鳴 · 蚯蚓出 · 王瓜生', 'Mole crickets chirp · Earthworms emerge · Wild gourds sprout'),
    accentLight: '#38776B',
    accentDark: '#8ACABB',
    particle: 'sunbeam',
    query: '初夏 清新 木吉他',
  },
  {
    id: 'xiaoman',
    index: 9,
    name: text('小满', '小滿', 'Grain Buds'),
    season: 'summer',
    tagline: text('麦穗渐满，小调慢慢哼', '麥穗漸滿，小調慢慢哼', 'A tune to hum as the wheat fills out'),
    phenology: text('苦菜秀 · 靡草死 · 麦秋至', '苦菜秀 · 靡草死 · 麥秋至', 'Sow thistles bloom · Tender grasses wither · Wheat ripens'),
    accentLight: '#79743F',
    accentDark: '#CEC887',
    particle: 'leaf',
    query: '田园 轻松 民谣',
  },
  {
    id: 'mangzhong',
    index: 10,
    name: text('芒种', '芒種', 'Grain in Ear'),
    season: 'summer',
    tagline: text('麦浪起伏，歌声过田埂', '麥浪起伏，歌聲過田埂', 'Songs carry across the rippling wheat'),
    phenology: text('螳螂生 · 鵙始鸣 · 反舌无声', '螳螂生 · 鵙始鳴 · 反舌無聲', 'Mantises hatch · Shrikes call · Mockingbirds fall silent'),
    accentLight: '#937039',
    accentDark: '#DBBC82',
    particle: 'sunbeam',
    query: '麦田 乡村 音乐',
  },
  {
    id: 'xiazhi',
    index: 11,
    name: text('夏至', '夏至', 'Summer Solstice'),
    season: 'summer',
    tagline: text('白昼最长，多听一首吧', '白晝最長，多聽一首吧', 'One more song for the longest day'),
    phenology: text('鹿角解 · 蜩始鸣 · 半夏生', '鹿角解 · 蜩始鳴 · 半夏生', 'Deer shed antlers · Cicadas begin to sing · Pinellia sprouts'),
    accentLight: '#407A89',
    accentDark: '#8DCDDC',
    particle: 'sunbeam',
    query: '夏日 海边 流行',
  },
  {
    id: 'xiaoshu',
    index: 12,
    name: text('小暑', '小暑', 'Minor Heat'),
    season: 'summer',
    tagline: text('蒲扇轻摇，爵士也摇摆', '蒲扇輕搖，爵士也搖擺', 'A palm fan sways to a little jazz'),
    phenology: text('温风至 · 蟋蟀居壁 · 鹰始挚', '溫風至 · 蟋蟀居壁 · 鷹始摯', 'Warm winds arrive · Crickets shelter in walls · Hawks learn to hunt'),
    accentLight: '#99613F',
    accentDark: '#E2AB87',
    particle: 'sunbeam',
    query: '夏日 慵懒 爵士',
  },
  {
    id: 'dashu',
    index: 13,
    name: text('大暑', '大暑', 'Major Heat'),
    season: 'summer',
    tagline: text('流萤点点，晚风送来歌', '流螢點點，晚風送來歌', 'Fireflies and songs on the evening breeze'),
    phenology: text('腐草为萤 · 土润溽暑 · 大雨时行', '腐草為螢 · 土潤溽暑 · 大雨時行', 'Old grass turns to fireflies · Damp earth steams · Downpours sweep through'),
    accentLight: '#487186',
    accentDark: '#99C3D6',
    particle: 'stars',
    query: '盛夏 夜晚 清凉',
  },
  {
    id: 'liqiu',
    index: 14,
    name: text('立秋', '立秋', 'Beginning of Autumn'),
    season: 'autumn',
    tagline: text('一叶知秋，听风拨弦', '一葉知秋，聽風撥弦', 'The first leaf falls, the wind plucks a string'),
    phenology: text('凉风至 · 白露降 · 寒蝉鸣', '涼風至 · 白露降 · 寒蟬鳴', 'Cool winds arrive · Dew settles · Autumn cicadas sing'),
    accentLight: '#916639',
    accentDark: '#DABA88',
    particle: 'leaf',
    query: '初秋 原声 吉他',
  },
  {
    id: 'chushu',
    index: 15,
    name: text('处暑', '處暑', 'End of Heat'),
    season: 'autumn',
    tagline: text('暑气渐收，听首慢歌', '暑氣漸收，聽首慢歌', 'A slow song as the heat slips away'),
    phenology: text('鹰乃祭鸟 · 天地始肃 · 禾乃登', '鷹乃祭鳥 · 天地始肅 · 禾乃登', 'Hawks lay out their prey · The air turns brisk · Grain ripens'),
    accentLight: '#827045',
    accentDark: '#D3BE92',
    particle: 'sunbeam',
    query: '夏末 秋初 慢歌',
  },
  {
    id: 'bailu',
    index: 16,
    name: text('白露', '白露', 'White Dew'),
    season: 'autumn',
    tagline: text('露凝草尖，琴音清亮', '露凝草尖，琴音清亮', 'Clear notes like dew on grass'),
    phenology: text('鸿雁来 · 玄鸟归 · 群鸟养羞', '鴻雁來 · 玄鳥歸 · 群鳥養羞', 'Wild geese arrive · Swallows fly home · Birds store food'),
    accentLight: '#567784',
    accentDark: '#A4C8D2',
    particle: 'mist',
    query: '清晨 空灵 钢琴',
  },
  {
    id: 'qiufen',
    index: 17,
    name: text('秋分', '秋分', 'Autumn Equinox'),
    season: 'autumn',
    tagline: text('一半秋阳，一半夜曲', '一半秋陽，一半夜曲', 'Half autumn sunlight, half nocturne'),
    phenology: text('雷始收声 · 蛰虫坯户 · 水始涸', '雷始收聲 · 蟄蟲坯戶 · 水始涸', 'Thunder fades · Insects seal their burrows · Waters recede'),
    accentLight: '#99633F',
    accentDark: '#E0AD86',
    particle: 'leaf',
    query: '秋日 古典 夜曲',
  },
  {
    id: 'hanlu',
    index: 18,
    name: text('寒露', '寒露', 'Cold Dew'),
    season: 'autumn',
    tagline: text('雁过长空，箫声渐远', '雁過長空，簫聲漸遠', 'Geese cross the sky as a flute fades'),
    phenology: text('鸿雁来宾 · 雀入大水为蛤 · 菊有黄华', '鴻雁來賓 · 雀入大水為蛤 · 菊有黃華', 'Late geese arrive · Sparrows turn into clams · Yellow chrysanthemums bloom'),
    accentLight: '#656982',
    accentDark: '#B6BADA',
    particle: 'mist',
    query: '深秋 洞箫 古风',
  },
  {
    id: 'shuangjiang',
    index: 19,
    name: text('霜降', '霜降', 'First Frost'),
    season: 'autumn',
    tagline: text('枫叶染霜，低音更暖', '楓葉染霜，低音更暖', 'Warm bass notes under frosted maples'),
    phenology: text('豺乃祭兽 · 草木黄落 · 蛰虫咸俯', '豺乃祭獸 · 草木黃落 · 蟄蟲咸俯', 'Jackals lay out prey · Leaves yellow and fall · Insects settle underground'),
    accentLight: '#9C584B',
    accentDark: '#E2A397',
    particle: 'leaf',
    query: '秋天 温暖 大提琴',
  },
  {
    id: 'lidong',
    index: 20,
    name: text('立冬', '立冬', 'Beginning of Winter'),
    season: 'winter',
    tagline: text('薄冰初结，听首暖歌', '薄冰初結，聽首暖歌', 'A warm melody for the first ice'),
    phenology: text('水始冰 · 地始冻 · 雉入大水为蜃', '水始冰 · 地始凍 · 雉入大水為蜃', 'Water begins to ice over · Ground freezes · Pheasants turn into giant clams'),
    accentLight: '#556F78',
    accentDark: '#A3C2CC',
    particle: 'mist',
    query: '初冬 暖心 流行',
  },
  {
    id: 'xiaoxue',
    index: 21,
    name: text('小雪', '小雪', 'Minor Snow'),
    season: 'winter',
    tagline: text('初雪轻落，琴声也轻', '初雪輕落，琴聲也輕', 'Soft piano for the first snowfall'),
    phenology: text('虹藏不见 · 天气上升地气下降 · 闭塞而成冬', '虹藏不見 · 天氣上升地氣下降 · 閉塞而成冬', 'Rainbows vanish · Sky and earth draw apart · Winter closes in'),
    accentLight: '#627596',
    accentDark: '#B3C7E4',
    particle: 'snow',
    query: '初雪 治愈 钢琴',
  },
  {
    id: 'daxue',
    index: 22,
    name: text('大雪', '大雪', 'Major Snow'),
    season: 'winter',
    tagline: text('寒意渐浓，听点温暖的', '寒意漸濃，聽點溫暖的', 'Something warm as the cold deepens'),
    phenology: text('鹖鴠不鸣 · 虎始交 · 荔挺出', '鶡鴠不鳴 · 虎始交 · 荔挺出', 'Hedan birds fall silent · Tigers begin to mate · Iris shoots emerge'),
    accentLight: '#536D91',
    accentDark: '#A8C3E4',
    particle: 'snow',
    query: '暖冬 民谣',
  },
  {
    id: 'dongzhi',
    index: 23,
    name: text('冬至', '冬至', 'Winter Solstice'),
    season: 'winter',
    tagline: text('长夜里，留一曲等天明', '長夜裡，留一曲等天明', 'One song to keep till dawn'),
    phenology: text('蚯蚓结 · 麋角解 · 水泉动', '蚯蚓結 · 麋角解 · 水泉動', 'Earthworms coil · Elk shed antlers · Springs begin to flow'),
    accentLight: '#675F83',
    accentDark: '#C0B5DE',
    particle: 'stars',
    query: '冬夜 静谧 纯音乐',
  },
]

// [Y × 0.2422 + C] − L, in the same order as terms. Day corrections checked
// against Purple Mountain Observatory (1900) and the HKO calendars (1901–2100).
const coefficients: Array<[c20: number, c21: number, corrections?: Record<number, number>]> = [
  [6.11, 5.4055, { 1982: 1, 2019: -1 }], // 小寒
  [20.84, 20.12, { 1979: 1, 2082: 1 }],
  [4.6295, 3.87, { 1914: -1, 1947: -1 }], // 立春
  [19.4599, 18.73, { 1923: -1, 2026: -1 }],
  [6.3826, 5.63, { 1915: -1, 1948: -1 }], // 惊蛰
  [21.4155, 20.646],
  [5.59, 4.81], // 清明
  [20.888, 20.1],
  [6.318, 5.52, { 1911: 1 }], // 立夏
  [21.86, 21.04, { 2008: 1 }],
  [6.5, 5.678, { 1902: 1 }], // 芒种
  [22.2, 21.37],
  [7.928, 7.108, { 1925: 1, 2016: 1 }], // 小暑
  [23.65, 22.83, { 1922: 1 }],
  [8.35, 7.5, { 2002: 1 }], // 立秋
  [23.95, 23.13],
  [8.44, 7.646], // 白露
  [23.822, 23.042, { 1913: 1, 1942: 1 }],
  [9.098, 8.318, { 1978: 1 }], // 寒露
  [24.218, 23.438, { 2089: 1 }],
  [8.218, 7.438, { 2089: 1 }], // 立冬
  [23.08, 22.36, { 1912: 1, 1978: 1 }],
  [7.9, 7.18, { 1917: -1 }], // 大雪
  [22.66, 21.94, { 1918: -1, 2021: -1 }],
]

const dayMs = 86400000
const leapYearsThrough = (year: number) => Math.floor(year / 4) - Math.floor(year / 100) + Math.floor(year / 400)

const termDay = (year: number, index: number) => {
  const [c20, c21, corrections] = coefficients[index]
  const base = year < 2000 ? 1900 : 2000
  const c = year < 2000 ? c20 : c21
  // The first four terms precede leap day.
  const leapDays = leapYearsThrough(index < 4 ? year - 1 : year) - leapYearsThrough(base)
  const day = Math.floor((year - base) * 0.2422 + c) - leapDays + (corrections?.[year] ?? 0)
  return Date.UTC(year, Math.floor(index / 2), day) / dayMs
}

const festivals = {
  newYear: {
    id: 'newYear',
    name: text('元旦', '元旦', 'New Year’s Day'),
    tagline: text('新年第一首，听点明亮的', '新年第一首，聽點明亮的', 'A bright first song for the year'),
    accentLight: '#A35850',
    accentDark: '#ECAA9F',
    particle: 'sunbeam',
    query: '新年 快乐 元气',
  },
  chuxi: {
    id: 'chuxi',
    name: text('除夕', '除夕', 'Lunar New Year’s Eve'),
    tagline: text('灯火团圆，老歌陪守岁', '燈火團圓，老歌陪守歲', 'Old favorites to see the year out'),
    accentLight: '#A04E42',
    accentDark: '#E89C8E',
    particle: 'stars',
    query: '除夕 团圆 经典老歌',
  },
  chunjie: {
    id: 'chunjie',
    name: text('春节', '春節', 'Spring Festival'),
    tagline: text('新岁开门，锣鼓迎春', '新歲開門，鑼鼓迎春', 'Gongs and drums welcome spring'),
    accentLight: '#AB493E',
    accentDark: '#F09E8D',
    particle: 'petal',
    query: '春节 喜庆 贺岁金曲',
  },
  yuanxiao: {
    id: 'yuanxiao',
    name: text('元宵', '元宵', 'Lantern Festival'),
    tagline: text('花灯照夜，笙歌满街', '花燈照夜，笙歌滿街', 'Lanterns glow and music fills the streets'),
    accentLight: '#A06234',
    accentDark: '#EAB783',
    particle: 'stars',
    query: '元宵 花灯 民乐',
  },
  qingming: {
    id: 'qingming',
    name: text('清明', '清明', 'Qingming'),
    tagline: text('遥寄思念，轻轻唱故乡', '遙寄思念，輕輕唱故鄉', 'A quiet song for those we miss'),
    accentLight: '#52756A',
    accentDark: '#A2C8BA',
    particle: 'rain',
    query: '思念 故乡 民谣',
  },
  duanwu: {
    id: 'duanwu',
    name: text('端午', '端午', 'Dragon Boat Festival'),
    tagline: text('艾草飘香，江上鼓声起', '艾草飄香，江上鼓聲起', 'River drums and the scent of mugwort'),
    accentLight: '#39756A',
    accentDark: '#92CCBA',
    particle: 'leaf',
    query: '端午 龙舟 鼓乐',
  },
  qixi: {
    id: 'qixi',
    name: text('七夕', '七夕', 'Qixi'),
    tagline: text('今夜星河，情歌唱给你', '今夜星河，情歌唱給你', 'A love song for you under the Milky Way'),
    accentLight: '#965C78',
    accentDark: '#DDA6C4',
    particle: 'stars',
    query: '七夕 浪漫 情歌',
  },
  zhongqiu: {
    id: 'zhongqiu',
    name: text('中秋', '中秋', 'Mid-Autumn Festival'),
    tagline: text('月满人间，千里共一曲', '月滿人間，千里共一曲', 'One moon, one song, a thousand miles apart'),
    accentLight: '#916B32',
    accentDark: '#E1BF85',
    particle: 'stars',
    query: '中秋 月亮 团圆',
  },
  chongyang: {
    id: 'chongyang',
    name: text('重阳', '重陽', 'Double Ninth Festival'),
    tagline: text('登高望远，重听旧时曲', '登高望遠，重聽舊時曲', 'Familiar tunes on a hilltop walk'),
    accentLight: '#93613C',
    accentDark: '#DDB088',
    particle: 'leaf',
    query: '重阳 经典 怀旧金曲',
  },
  dongzhi: {
    id: 'dongzhi',
    name: text('冬至', '冬至', 'Winter Solstice'),
    tagline: text('一家围坐，听熟悉的歌', '一家圍坐，聽熟悉的歌', 'Familiar songs around the family table'),
    accentLight: '#92604C',
    accentDark: '#E1AE95',
    particle: 'snow',
    query: '冬至 温暖 回家',
  },
  christmas: {
    id: 'christmas',
    name: text('圣诞', '聖誕', 'Christmas'),
    tagline: text('铃声轻响，爵士暖冬夜', '鈴聲輕響，爵士暖冬夜', 'Sleigh bells and fireside jazz'),
    accentLight: '#407466',
    accentDark: '#99CCB7',
    particle: 'snow',
    query: '圣诞 爵士',
  },
} satisfies Record<string, FestivalInfo>

// HKO Gregorian–lunar conversion tables, MMDD of the regular (non-leap) months.
const lunarDates: Partial<Record<number, [春节: number, 端午: number, 七夕: number, 中秋: number, 重阳: number]>> = {
  2023: [122, 622, 822, 929, 1023],
  2024: [210, 610, 810, 917, 1011],
  2025: [129, 531, 829, 1006, 1029],
  2026: [217, 619, 819, 925, 1018],
  2027: [206, 609, 808, 915, 1008],
  2028: [126, 528, 826, 1003, 1026],
  2029: [213, 616, 816, 922, 1016],
  2030: [203, 605, 805, 912, 1005],
  2031: [123, 624, 824, 1001, 1024],
  2032: [211, 612, 812, 919, 1012],
  2033: [131, 601, 801, 908, 1001],
  2034: [219, 620, 820, 927, 1020],
  2035: [208, 610, 810, 916, 1009],
  2036: [128, 530, 828, 1004, 1027],
  2037: [215, 618, 817, 924, 1017],
  2038: [204, 607, 807, 913, 1007],
  2039: [124, 527, 826, 1002, 1026],
  2040: [212, 614, 814, 920, 1014],
  2041: [201, 603, 803, 910, 1003],
  2042: [122, 622, 822, 928, 1022],
}

const getFestival = (date: Date, term?: SolarTermInfo): FestivalInfo | undefined => {
  const year = date.getUTCFullYear()
  const mmdd = (date.getUTCMonth() + 1) * 100 + date.getUTCDate()
  if (mmdd == 101) return festivals.newYear
  if (mmdd == 1225) return festivals.christmas
  if (term?.id == 'qingming' || term?.id == 'dongzhi') return festivals[term.id]

  const dates = lunarDates[year]
  if (!dates) return
  const [spring, dragonBoat, qixi, midAutumn, doubleNinth] = dates
  const springDay = Date.UTC(year, Math.floor(spring / 100) - 1, spring % 100) / dayMs
  const offset = Math.floor(date.getTime() / dayMs) - springDay
  if (offset == -1) return festivals.chuxi
  if (offset == 0) return festivals.chunjie
  if (offset == 14) return festivals.yuanxiao
  if (mmdd == dragonBoat) return festivals.duanwu
  if (mmdd == qixi) return festivals.qixi
  if (mmdd == midAutumn) return festivals.zhongqiu
  if (mmdd == doubleNinth) return festivals.chongyang
}

export const getSolarTermSnapshot = (date = new Date()): SolarTermSnapshot => {
  // Compare whole calendar days in UTC+8, independent of device time zone and DST.
  const chinaDate = new Date(date.getTime() + 8 * 3600000)
  const year = chinaDate.getUTCFullYear()
  const today = Math.floor(chinaDate.getTime() / dayMs)
  let index = chinaDate.getUTCMonth() * 2
  if (today < termDay(year, index)) index--
  else if (today >= termDay(year, index + 1)) index++

  const current = terms[(index + 24) % 24]
  const next = terms[(index + 1) % 24]
  const start = termDay(index < 0 ? year - 1 : year, current.index)
  const end = termDay(index == 23 ? year + 1 : year, next.index)
  const isTermDay = today == start
  const festival = getFestival(chinaDate, isTermDay ? current : undefined)
  return {
    date,
    current,
    dayInTerm: today - start + 1,
    isTermDay,
    next,
    daysUntilNext: end - today,
    festival,
    stampText: festival?.name ?? (isTermDay ? current.name : undefined),
  }
}

const weatherScenes: Record<WeatherKind, MoodScene> = {
  clear: { id: 'clear', label: text('晴空散步', '晴空散步', 'Sunny Walk'), icon: 'wb-sunny', query: '晴天 散步 轻快' },
  cloudy: { id: 'cloudy', label: text('云下漫游', '雲下漫遊', 'Under the Clouds'), icon: 'cloud', query: '阴天 舒缓 独立流行' },
  rain: { id: 'rain', label: text('雨落窗前', '雨落窗前', 'Rain at the Window'), icon: 'beach-access', query: '雨天 轻音乐' },
  snow: { id: 'snow', label: text('落雪无声', '落雪無聲', 'Quiet Snowfall'), icon: 'ac-unit', query: '下雪天 安静 纯音乐' },
  fog: { id: 'fog', label: text('雾中漫步', '霧中漫步', 'Into the Mist'), icon: 'foggy', query: '雾气 氛围音乐' },
  wind: { id: 'wind', label: text('迎风骑行', '迎風騎行', 'Riding the Wind'), icon: 'air', query: '骑行 自由 公路音乐' },
  storm: { id: 'storm', label: text('雷雨入眠', '雷雨入眠', 'Sleep to Thunder'), icon: 'thunderstorm', query: '雷雨声 白噪音' },
}

const periodScenes: Record<DayPeriod, MoodScene> = {
  morning: { id: 'morning', label: text('晨光初醒', '晨光初醒', 'First Light'), icon: 'flare', query: '清晨 起床 元气' },
  afternoon: { id: 'afternoon', label: text('午后咖啡', '午後咖啡', 'Coffee Break'), icon: 'local-cafe', query: '午后 咖啡馆 爵士' },
  dusk: { id: 'dusk', label: text('落日归途', '落日歸途', 'Home at Sunset'), icon: 'headset', query: '黄昏 下班 路上' },
  night: { id: 'night', label: text('枕边夜话', '枕邊夜話', 'After Hours'), icon: 'nights-stay', query: '深夜 耳机 温柔人声' },
}

const seasonScenes: Record<SeasonKind, MoodScene> = {
  spring: { id: 'spring', label: text('花间小径', '花間小徑', 'Blossom Lane'), icon: 'music-note', query: '春游 轻快 日系' },
  summer: { id: 'summer', label: text('海盐汽水', '海鹽汽水', 'Seaside Soda'), icon: 'music-note', query: '夏日 汽水 清爽流行' },
  autumn: { id: 'autumn', label: text('梧桐旧巷', '梧桐舊巷', 'Autumn Lanes'), icon: 'music-note', query: '秋天 怀旧 粤语' },
  winter: { id: 'winter', label: text('壁炉微光', '壁爐微光', 'Fireside Glow'), icon: 'fireplace', query: '冬日 壁炉 爵士' },
}

const termIcons: Record<ParticleKind, string> = {
  sunbeam: 'auto-awesome', rain: 'water-drop', snow: 'grain', petal: 'spa', leaf: 'eco', stars: 'auto-awesome', mist: 'filter-drama',
}

export const buildMoodScenes = ({ period, snapshot, weatherKind }: {
  period: DayPeriod
  snapshot: SolarTermSnapshot
  weatherKind?: WeatherKind | null
}): MoodScene[] => {
  const { current, festival } = snapshot
  const scenes: MoodScene[] = []
  if (weatherKind && weatherKind != 'clear' && weatherKind != 'cloudy') scenes.push(weatherScenes[weatherKind])
  if (festival) {
    // Qingming and the solstice each have a festival and a separate seasonal listening theme.
    const label = festival.id == 'qingming' ? text('清明寄思', '清明寄思', 'In Remembrance')
      : festival.id == 'dongzhi' ? text('冬至团圆', '冬至團圓', 'Solstice Reunion') : festival.name
    scenes.push({
      id: 'festival__' + festival.id,
      label,
      icon: festival.id == 'qingming' ? 'spa' : 'celebration',
      query: festival.query,
      accent: festival.accentLight,
    })
  }
  scenes.push({
    id: 'term__' + current.id,
    label: current.name,
    icon: termIcons[current.particle],
    query: current.query,
    accent: current.accentLight,
  }, periodScenes[period])
  if (weatherKind == 'clear' || weatherKind == 'cloudy') scenes.push(weatherScenes[weatherKind])
  if (scenes.length < 4) scenes.push(seasonScenes[current.season])
  if (scenes.length < 4) scenes.push({ id: 'focus', label: text('静心片刻', '靜心片刻', 'Quiet Focus'), icon: 'cloud', query: '专注 阅读 轻音乐' })
  return scenes
}

const weatherTips: Record<WeatherKind, LocalizedText> = {
  clear: text('天色清朗，晒着光听首轻快的', '天色清朗，曬著光聽首輕快的', 'Clear skies, perfect for something bright'),
  cloudy: text('微凉多云，让旋律照亮片刻', '微涼多雲，讓旋律照亮片刻', 'Soft clouds outside, warm melodies within'),
  rain: text('雨声敲窗，把节奏放慢一点', '雨聲敲窗，把節奏放慢一點', 'Rain on the glass, slow the tempo down'),
  snow: text('窗外落雪，耳机里先暖起来', '窗外落雪，耳機裡先暖起來', 'Snow outside, warmth in your ears'),
  fog: text('雾色朦胧，适合一首干净的歌', '霧色朦朧，適合一首乾淨的歌', 'Misty air calls for a clear melody'),
  wind: text('风声起落，戴上耳机自在听', '風聲起落，戴上耳機自在聽', 'Breezy outside, put on something free'),
  storm: text('风雨再急，音乐里总有安稳', '風雨再急，音樂裡總有安穩', 'Steady music through the passing storm'),
}

const seasonTips: Record<SeasonKind, [LocalizedText, LocalizedText]> = {
  spring: [
    text('春风很轻，好歌也在路上', '春風很輕，好歌也在路上', 'Gentle spring breeze, fresh songs ahead'),
    text('草木初长，听一首松弛的歌', '草木初長，聽一首鬆弛的歌', 'New green outside, easy rhythms inside'),
  ],
  summer: [
    text('暑气渐升，来一首清凉旋律', '暑氣漸升，來一首清涼旋律', 'Warm air outside, a cool track to unwind'),
    text('日光漫长，让微风和音乐作伴', '日光漫長，讓微風和音樂作伴', 'Long sunlit hours with a breezy soundtrack'),
  ],
  autumn: [
    text('秋风微凉，适合重温几首老歌', '秋風微涼，適合重溫幾首老歌', 'Crisp autumn air, time for familiar classics'),
    text('落叶轻响，把思绪交给旋律', '落葉輕響，把思緒交給旋律', 'Falling leaves and unhurried tunes'),
  ],
  winter: [
    text('风有点凉，耳机里一直很暖', '風有點涼，耳機裡一直很暖', 'Chilly wind outside, always warm in your ears'),
    text('围炉听歌，把今天过得慢一点', '圍爐聽歌，把今天過得慢一點', 'Take today slowly with a warm song'),
  ],
}

const periodTips: Record<DayPeriod, LocalizedText> = {
  morning: text('新的一天，从喜欢的旋律开始', '新的一天，從喜歡的旋律開始', 'Start the morning with a favorite song'),
  afternoon: text('午后微倦，给耳朵充一会儿电', '午後微倦，給耳朵充一會兒電', 'A gentle recharge for the afternoon'),
  dusk: text('忙完一天，让晚风和歌陪你', '忙完一天，讓晚風和歌陪你', 'Unwind with the evening breeze and music'),
  night: text('世界安静了，慢慢听完这一首', '世界安靜了，慢慢聽完這一首', 'The world is quiet—linger on this song'),
}

export const buildWarmTips = ({ period, snapshot, weatherKind }: {
  period: DayPeriod
  snapshot: SolarTermSnapshot
  weatherKind?: WeatherKind | null
}): LocalizedText[] => {
  const { current, festival } = snapshot
  const list: LocalizedText[] = [festival?.tagline ?? current.tagline]
  if (festival) list.push(current.tagline)
  if (weatherKind) list.push(weatherTips[weatherKind])
  list.push(periodTips[period], ...seasonTips[current.season])
  const seen = new Set<string>()
  return list.filter(item => {
    if (seen.has(item.zh_cn)) return false
    seen.add(item.zh_cn)
    return true
  }).slice(0, 5)
}

const searchMoodPlaylist = async(query: string) => {
  const { list }: { list: ListInfoItem[] } = await musicSdk.wy.songList.search(query, 1, 6)
  const item = list.find(item => /^[1-9]\d*$/.test(item.id) && (item.total == null || Number(item.total) > 0))
  if (!item) throw new Error('No matching playlist')
  const { list: tracks } = await getListDetail(item.id, 'wy', 1)
  if (!tracks.length) throw new Error('Empty playlist')
  return tracks
}

export const playMoodScene = async(scene: MoodScene): Promise<boolean> => {
  try {
    const tracks = await searchMoodPlaylist(scene.query).catch(async() => {
      const { list }: { list: unknown[] } = await musicSdk.wy.musicSearch.search(scene.query, 1, 20)
      return list.map(toNewMusicInfo)
    })
    if (!tracks.length) throw new Error('No matching songs')
    await setTempList(scene.id, [...tracks], pickLocaleText(scene.label))
    await playList(LIST_IDS.TEMP, 0)
    return true
  } catch {
    toast(pickLocaleText(text('暂时没能播放，稍后再试吧', '暫時沒能播放，稍後再試吧', 'Couldn’t play this mix. Try again in a moment.')))
    return false
  }
}
