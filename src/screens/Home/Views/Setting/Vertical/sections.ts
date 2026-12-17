import { Platform } from 'react-native'
import { type I18n, type Message } from '@/lang'

const isAndroid = Platform.OS == 'android'
const groups = [
  ['basic', 'player', 'source'],
  ['other', 'sync'],
  ['advanced', 'version', 'about'],
] as const

export type SettingScreenIds = typeof groups[number][number]
export type AdvancedPanel = 'lyrics' | 'list' | 'search' | 'system' | 'maintenance'
export interface SettingTarget {
  id: SettingScreenIds
  panel?: AdvancedPanel
}

// The shared settingActiveId only stores the top-level group.
let activePanel: AdvancedPanel | undefined
export const getActiveTarget = (): SettingTarget => ({ id: global.lx.settingActiveId, panel: activePanel })
export const rememberTarget = ({ id, panel }: SettingTarget) => {
  global.lx.settingActiveId = id
  activePanel = panel
}

const titles = {
  zh_cn: { player: '播放与音效', system: '系统与操作', maintenance: '缓存与日志' },
  zh_tw: { player: '播放與音效', system: '系統與操作', maintenance: '快取與日誌' },
  en_us: { player: 'Playback & Sound', system: 'System & Controls', maintenance: 'Cache & Logs' },
}

const iosDeviceProfileHints = {
  zh_cn: '为蓝牙耳机、有线耳机与扬声器分别记忆音量和音质',
  zh_tw: '為藍牙耳機、有線耳機與揚聲器分別記憶音量與音質',
  en_us: 'Remember volume and quality for each Bluetooth device, wired headset and speaker',
}
export const deviceProfileHint = (t: I18n['t']) => isAndroid ? t('setting_device_profiles_desc') : iosDeviceProfileHints[global.i18n.locale]

export const sectionTitle = (t: I18n['t'], id: SettingScreenIds, panel?: AdvancedPanel) => {
  if (panel) {
    switch (panel) {
      case 'lyrics': return t('lyric_mode_title')
      case 'list': return t('setting_list')
      case 'search': return t('setting_search')
      case 'system':
      case 'maintenance': return titles[global.i18n.locale][panel]
    }
  }
  switch (id) {
    case 'basic': return t('setting_appearance')
    case 'player': return isAndroid ? titles[global.i18n.locale].player : t('setting_player')
    case 'other': return t('setting_storage')
    case 'sync': return `${t('setting_sync')} · ${t('setting_backup')}`
    default: return t(`setting_${id}`)
  }
}

export interface DirectoryRow extends SettingTarget {
  title: string
  hint: string
  icon: string
  tint: string
  keywords: string[]
  children?: DirectoryRow[]
}

export const buildDirectory = (t: I18n['t'], sourceNames: string[] = []): DirectoryRow[][] => {
  const labels = (...keys: Array<keyof Message>) => keys.map(key => t(key))
  const androidLabels = (...keys: Array<keyof Message>) => isAndroid ? labels(...keys) : []
  const hint = (...keys: Array<keyof Message>) => labels(...keys).join(' · ')
  const quality = ['128k', '320k', 'flac', 'flac24bit', ...labels('play_quality_128k', 'play_quality_320k', 'play_quality_flac', 'play_quality_flac24bit')]
  const advanced = (panel: AdvancedPanel, icon: string, hint: string, keywords: string[]): DirectoryRow => ({
    id: 'advanced', panel, title: sectionTitle(t, 'advanced', panel), icon, tint: '#747884', hint, keywords,
  })

  const sections = {
    basic: {
      icon: 'palette',
      tint: '#8557D6',
      hint: hint('theme_mode_title', 'theme_accent_title', 'setting_basic_lang'),
      keywords: [
        ...labels(
          'setting_minimal_mode', 'setting_minimal_mode_desc',
          'setting_basic_theme', 'theme_mode_system', 'theme_mode_light', 'theme_mode_dark', 'theme_oled_black', 'theme_oled_black_desc',
          'theme_accent_crimson', 'theme_accent_emerald', 'theme_accent_azure', 'theme_accent_amber',
          'theme_accent_violet', 'theme_accent_slate', 'theme_accent_cover',
          'setting_basic_glass_quality', 'setting_basic_glass_quality_high', 'setting_basic_glass_quality_standard',
          'setting_basic_glass_quality_low', 'setting_basic_font_size', 'setting_basic_font_size_preview',
        ),
        ...androidLabels('setting_lyric_desktop', 'setting_lyric_desktop_enable'),
        '极简模式', '极简', '纯净', 'minimal', '液态玻璃', '深色模式', '浅色模式', '跟随封面取色', '字号预览',
      ],
    },
    player: {
      icon: 'play-arrow',
      tint: '#E63855',
      hint: hint('play_quality_button', 'autoplay_title', 'setting_player_audio_fade'),
      keywords: [
        ...labels('setting_player', 'setting_play_play_quality', 'autoplay_desc', 'setting_player_save_play_time'),
        ...androidLabels(
          'setting_play_handle_audio_focus', 'setting_play_show_bluetooth_lyric', 'setting_play_show_bluetooth_full_lyric',
          'setting_play_show_notification_image',
        ),
        ...labels(
          'setting_play_show_translation', 'setting_play_show_roma', 'setting_play_s2t',
          'setting_loudness_norm', 'setting_loudness_norm_desc', 'setting_device_profiles',
        ),
        deviceProfileHint(t),
        ...labels(
          'setting_device_save', 'play_detail_setting_volume', 'play_detail_setting_playback_rate_reset',
          'setting_auto_resume_headset', 'setting_auto_driving_mode', 'driving_mode_enter',
          'play_detail_setting_lrc_font_size', 'play_detail_setting_lrc_align', 'setting_live_preview',
          'play_detail_setting_lrc_align_left', 'play_detail_setting_lrc_align_center', 'play_detail_setting_lrc_align_right',
        ),
        ...quality, '默认音质', '断点续播', ...(isAndroid ? ['音频焦点'] : []), '简繁转换', '无限漫游自动续播',
        ...(isAndroid ? ['EQ'] : []), '当前设备', '输出设备档案', '耳机自动续播', '车载蓝牙自动驾驶', '歌词样式预览', '歌词预览',
      ],
    },
    source: {
      icon: 'library-music',
      tint: '#2878D7',
      hint: t('setting_basic_source_user_api_btn'),
      keywords: [
        ...labels(
          'setting_basic_source', 'setting_basic_source_title', 'user_api_title', 'user_api_btn_import',
          'user_api_btn_import_local', 'user_api_btn_import_online', 'user_api_allow_show_update_alert', 'user_api_readme',
        ),
        ...sourceNames, '自定义音源脚本', '自訂音源腳本', 'API', 'script',
      ],
    },
    other: {
      icon: 'folder-open',
      tint: '#C86C12',
      hint: hint('setting_download_quality', 'setting_other_cache_clear_btn'),
      keywords: [
        ...labels(
          'setting_download_quality_follow', 'download_wifi_only', 'setting_play_cache_size', 'setting_play_cache_size_no_cache',
          'setting__other_resource_cache', 'setting_other_cache_size', 'setting__other_dislike_list', 'setting_other_dislike_list_show_btn',
        ),
        ...quality, '离线下载音质', '缓存上限', '拒绝列表', '不喜欢列表',
      ],
    },
    sync: {
      icon: 'sync',
      tint: '#21885F',
      hint: hint('setting_sync_login', 'setting_sync_enable', 'setting_backup_part_import_list', 'setting_backup_part_export_list'),
      keywords: [
        ...labels('setting_sync_username', 'setting_sync_password', 'setting_sync_logout', 'setting_backup_part'),
        'backup', '导入导出',
      ],
    },
    advanced: {
      icon: 'tune',
      tint: '#747884',
      hint: t('setting_advanced_hint'),
      keywords: [],
      children: [
        advanced('lyrics', 'lyrics', hint('lyric_mode_desktop', 'lyric_mode_statusbar'), [
          ...labels(
            'lyric_mode_off', 'lyric_statusbar_desc', 'setting_lyric_desktop_lock', 'desktop_lyric_preset_title',
            'desktop_lyric_preset_compact', 'desktop_lyric_preset_standard', 'desktop_lyric_preset_cinema',
            'desktop_lyric_drag_hint', 'setting_live_preview',
          ),
          '歌词显示模式', '桌面歌词', '桌面悬浮歌词', '状态栏歌词', '歌词位置', '悬浮歌词预览',
        ]),
        advanced('list', 'queue-music', hint('search_type_album', 'stats_duration'), labels(
          'setting_list_show_album_name', 'setting_list_show interval', 'setting_list_click_action',
          'setting_list_add_music_location_type', 'setting_list_add_music_location_type_top', 'setting_list_add_music_location_type_bottom',
        )),
        advanced('search', 'search', hint('search_hot_search', 'search_history_search'),
          labels('setting_search_show_hot_search', 'setting_search_show_history_search')),
        advanced('system', 'settings', isAndroid ? hint('setting_basic_share_type', 'setting_play_audio_offload') : t('setting_basic_share_type'), [
          ...androidLabels('setting_basic_use_system_file_selector', 'setting_basic_always_keep_statusbar_height'),
          ...labels(
            'setting_play_auto_clean_played_list', 'setting_basic_share_type_system', 'setting_basic_share_type_clipboard',
            'setting_basic_home_page_scroll', 'setting_basic_allow_progress_bar_seek',
          ),
        ]),
        advanced('maintenance', 'storage', hint('setting__other_meta_cache', 'setting_other_log_btn_show'), [
          ...labels(
            'setting__other_lyric_raw_clear_btn', 'setting__other_other_source_clear_btn', 'setting_other_log',
            'setting_other_log_sync_log', 'setting_other_log_user_api_log', 'setting_other_log_btn_clean',
          ),
          '元数据缓存', '清空日志',
        ]),
      ].filter(row => isAndroid || row.panel != 'lyrics'),
    },
    version: {
      icon: 'refresh',
      tint: '#6264CE',
      hint: t('version_label_current_ver') + process.versions.app,
      keywords: [
        ...androidLabels('version_btn_check', 'version_btn_download', 'version_btn_update'),
        ...labels('setting_version_show_ver_modal', 'version_label_latest_ver', 'version_label_change_log', 'version_label_history'),
      ],
    },
    about: {
      icon: 'info-outline',
      tint: '#747884',
      hint: `${t('app_name')} v${process.versions.app}`,
      keywords: ['云商音乐', '关于', '使用说明', '许可协议'],
    },
  }
  return groups.map(group => group.map(id => ({ id, title: sectionTitle(t, id), ...sections[id] })))
}

const normalize = (text: string) => text.toLowerCase().replace(/[\s‐‑–-]/g, '')

export const filterDirectory = (directory: DirectoryRow[][], query: string) => {
  const term = normalize(query)
  if (!term) return directory
  const matches = (value: string) => normalize(value).includes(term)
  const matchRow = (row: DirectoryRow) => {
    if (matches(row.title) || matches(row.hint) || matches(row.panel ?? row.id)) return [row]
    const hint = row.keywords.find(matches)
    return hint ? [{ ...row, hint }] : []
  }
  const results = directory.flat().flatMap(row => {
    const children = row.children?.flatMap(matchRow)
    if (children?.length) return children.map(child => ({ ...child, title: `${row.title} · ${child.title}` }))
    return matchRow(row)
  })
  return results.length ? [results] : []
}
