import { memo, useCallback, useEffect, useRef, useState } from 'react'
import { AppState, Platform, StyleSheet, useWindowDimensions, View, type GestureResponderEvent } from 'react-native'
import GlassTabs from '@/components/common/GlassTabs'
import Text from '@/components/common/Text'
import { updateSetting } from '@/core/common'
import {
  checkDesktopLyricOverlayPermission, hideDesktopLyric, openDesktopLyricOverlayPermissionActivity, showDesktopLyric,
} from '@/core/desktopLyric'
import { useI18n } from '@/lang'
import { useSetting } from '@/store/setting/hook'
import settingState from '@/store/setting/state'
import { useTheme } from '@/store/theme/hook'
import * as statusBarLyric from '@/utils/nativeModules/statusBarLyric'
import { checkNotificationPermission, confirmDialog, toast } from '@/utils/tools'
import Section from '../../components/Section'
import IsLockLyric from './IsLockLyric'

type Mode = LX.AppSetting['lyric.displayMode']
type Preset = LX.AppSetting['desktopLyric.preset']
type Position = Pick<LX.AppSetting, 'desktopLyric.position.x' | 'desktopLyric.position.y' | 'desktopLyric.textPosition.x' | 'desktopLyric.textPosition.y'>

const presets = {
  compact: { fontSize: 150, lines: 1, width: 68, opacity: 85 },
  standard: { fontSize: 180, lines: 2, width: 86, opacity: 95 },
  cinema: { fontSize: 240, lines: 3, width: 96, opacity: 100 },
}

const presetSettings = (preset: Preset) => {
  const { fontSize, lines, width, opacity } = presets[preset]
  return {
    'desktopLyric.preset': preset,
    'desktopLyric.style.fontSize': fontSize,
    'desktopLyric.isSingleLine': lines == 1,
    'desktopLyric.maxLineNum': lines,
    'desktopLyric.width': width,
    'desktopLyric.style.opacity': opacity,
  }
}

const saveMode = (mode: Mode) => {
  statusBarLyric.setEnabled(mode == 'statusbar')
  updateSetting({ 'lyric.displayMode': mode, 'desktopLyric.enable': mode == 'desktop' })
}

// Basic settings and the player can change the floating window while this page is closed.
const syncDesktopSwitch = () => {
  const { setting } = settingState
  const mode = setting['lyric.displayMode']
  const desktop = setting['desktopLyric.enable']
  if (desktop != (mode == 'desktop')) saveMode(desktop ? 'desktop' : 'off')
}
if (Platform.OS == 'android') {
  setImmediate(() => {
    syncDesktopSwitch()
    global.state_event.on('configUpdated', keys => {
      if (keys.includes('desktopLyric.enable')) syncDesktopSwitch()
    })
  })
}

const hasOverlayPermission = async() => {
  try {
    await checkDesktopLyricOverlayPermission()
    return true
  } catch (error) {
    if (error instanceof Error && error.message.includes('Permission denied')) return false
    throw error
  }
}

const canvasHeight = 210
const clamp = (fraction: number) => Math.min(1, Math.max(0, fraction))

const Preview = ({ setting, onChange }: { setting: LX.AppSetting, onChange: (position: Position) => void }) => {
  const t = useI18n()
  const theme = useTheme()
  const [canvasWidth, setCanvasWidth] = useState(0)
  const [draft, setDraft] = useState<Position>()
  const screen = useWindowDimensions()
  const width = setting['desktopLyric.width']
  const size = setting['desktopLyric.style.fontSize'] / 10
  const lines = setting['desktopLyric.maxLineNum']
  const height = Math.min(canvasHeight, 12 + Math.max(18, size) * Math.min(3, lines))
  // Android stores the window's top-left corner as a percentage of the entire screen.
  const maxY = Math.max(0, 100 * (1 - lines * size * screen.fontScale * 1.2 / screen.height))
  const position = draft ?? setting
  const textAlign = position['desktopLyric.textPosition.x']
  const vertical = position['desktopLyric.textPosition.y']
  const place = ({ nativeEvent }: GestureResponderEvent): Position => {
    const x = clamp(nativeEvent.locationX / canvasWidth)
    const y = clamp(nativeEvent.locationY / canvasHeight)
    return {
      'desktopLyric.position.x': x * (100 - width),
      'desktopLyric.position.y': y * maxY,
      'desktopLyric.textPosition.x': x < 1 / 3 ? 'left' : x > 2 / 3 ? 'right' : 'center',
      'desktopLyric.textPosition.y': y < 1 / 3 ? 'top' : y > 2 / 3 ? 'bottom' : 'center',
    }
  }
  const line = { textAlign, fontSize: size * 0.79, lineHeight: Math.max(18, size) }

  return (
    <View style={styles.preview}>
      <Text style={styles.heading}>{t('setting_live_preview')}</Text>
      <Text size={13} color={theme['c-650']}>{t('desktop_lyric_drag_hint')}</Text>
      <View style={[styles.canvas, { backgroundColor: theme['c-100'] }]}
        onLayout={event => { setCanvasWidth(event.nativeEvent.layout.width) }}
        onStartShouldSetResponder={() => canvasWidth > 0}
        onResponderGrant={event => {
          setDraft(place(event))
          return true
        }}
        onResponderMove={event => { setDraft(place(event)) }}
        onResponderRelease={event => {
          onChange(place(event))
          setDraft(undefined)
        }}
        onResponderTerminationRequest={() => false}
        onResponderTerminate={() => { setDraft(undefined) }}>
        <View pointerEvents="none" style={[styles.lyrics, {
          width: `${width}%`,
          height,
          left: `${Math.min(position['desktopLyric.position.x'], 100 - width)}%`,
          top: maxY ? clamp(position['desktopLyric.position.y'] / maxY) * (canvasHeight - height) : 0,
          opacity: setting['desktopLyric.style.opacity'] / 100,
          justifyContent: vertical == 'top' ? 'flex-start' : vertical == 'bottom' ? 'flex-end' : 'center',
          backgroundColor: theme['c-content-background'],
        }]}>
          <Text allowFontScaling={false} numberOfLines={1} style={line} color={theme['c-primary']}>{t('setting_lyric_preview_line1')}</Text>
          {lines > 1 && <Text allowFontScaling={false} numberOfLines={1} style={line}>{t('setting_lyric_preview_line2')}</Text>}
        </View>
      </View>
    </View>
  )
}

export default memo(() => {
  const t = useI18n()
  const theme = useTheme()
  const setting = useSetting()
  const mode = setting['lyric.displayMode']
  const preset = setting['desktopLyric.preset']
  const pendingPermission = useRef(false)
  const [busy, setBusy] = useState(false)

  const select = useCallback(async(next: Mode, patch?: Partial<LX.AppSetting>, returning = false) => {
    if (next == mode && !patch && !returning) return
    setBusy(true)
    try {
      if (next == 'statusbar') {
        if (!await statusBarLyric.isSupported()) {
          toast(`${t('lyric_mode_statusbar')} · Android 8.0+`)
          return
        }
        await checkNotificationPermission()
      }
      if (next == 'desktop' && !await hasOverlayPermission()) {
        if (returning) return
        if (await confirmDialog({ message: t('setting_lyric_desktop_permission_tip'), confirmButtonText: t('agree_go') })) {
          pendingPermission.current = true
          await openDesktopLyricOverlayPermissionActivity()
        }
        return
      }

      // The Android overlay reads coordinates when created and has no live position setter.
      if (mode == 'desktop') await hideDesktopLyric()
      if (next == 'desktop') {
        updateSetting(patch ?? presetSettings(preset))
        try {
          await showDesktopLyric()
        } catch (error) {
          await hideDesktopLyric()
          if (mode == 'desktop') saveMode('off')
          throw error
        }
      }
      if (mode != next) saveMode(next)
    } finally {
      setBusy(false)
    }
  }, [mode, preset, t])

  useEffect(() => {
    const listener = AppState.addEventListener('change', state => {
      if (state != 'active' || !pendingPermission.current) return
      pendingPermission.current = false
      void select('desktop', undefined, true)
    })
    return () => { listener.remove() }
  }, [select])

  return (
    <Section title={t('lyric_mode_title')}>
      <View pointerEvents={busy ? 'none' : 'auto'}>
        <View style={styles.controls}>
          <GlassTabs<Mode> compact value={mode} onChange={next => { void select(next) }} items={[
            { id: 'off', label: t('lyric_mode_off') },
            { id: 'desktop', label: t('lyric_mode_desktop') },
            { id: 'statusbar', label: t('lyric_mode_statusbar') },
          ]} />
          {mode == 'statusbar' && <Text size={13} color={theme['c-650']}>{t('lyric_statusbar_desc')}</Text>}
        </View>
        {mode == 'desktop' && <>
          <IsLockLyric />
          <View style={styles.controls}>
            <Text style={styles.heading}>{t('desktop_lyric_preset_title')}</Text>
            <GlassTabs<Preset> compact value={preset} onChange={id => { void select('desktop', presetSettings(id)) }} items={[
              { id: 'compact', label: t('desktop_lyric_preset_compact') },
              { id: 'standard', label: t('desktop_lyric_preset_standard') },
              { id: 'cinema', label: t('desktop_lyric_preset_cinema') },
            ]} />
            <Preview setting={setting} onChange={position => { void select('desktop', position) }} />
          </View>
        </>}
      </View>
    </Section>
  )
})

const styles = StyleSheet.create({
  controls: { marginLeft: 15, gap: 10 },
  heading: { fontWeight: '600' },
  preview: { gap: 6, marginTop: 10 },
  canvas: { height: canvasHeight, borderRadius: 16, overflow: 'hidden', marginTop: 6 },
  lyrics: { position: 'absolute', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 12 },
})
