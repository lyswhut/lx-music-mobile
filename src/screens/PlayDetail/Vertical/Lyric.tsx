import { memo, useMemo, useEffect, useRef, useState, useCallback, type ReactNode } from 'react'
import { ActivityIndicator, Animated, Easing, Platform, Pressable, requireNativeComponent, StyleSheet, useAnimatedValue, View, type ViewProps, type FlatList, type FlatListProps, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import Glass, { useGlassColors } from '@/components/common/Glass'
import SharePosterModal, { type LyricPosterData } from '@/components/common/SharePosterModal'
import SpringPressable from '@/components/common/SpringPressable'
import { updateSetting } from '@/core/common'
import { toggleRoma, toggleTranslation } from '@/core/lyric'
import { setLyricOffset, useLyricOffset } from '@/core/lyricOffset'
import { getLyricInfo } from '@/core/music'
import { setMusicInfo } from '@/core/player/playInfo'
import { getLyricTime, type Line, type LyricClock, useLrcPlay, useLrcSet } from '@/plugins/lyric'
import { clipboardWriteText, createStyle, toast } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useSettingValue } from '@/store/setting/hook'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { setSpText } from '@/utils/pixelRatio'
import playerState from '@/store/player/state'
import { MOTION_DURATION, MOTION_SPRING } from '@/theme/motion'
import { haptic } from '@/utils/haptics'
import { useReducedMotion } from '@/utils/hooks/useReducedMotion'
import { type LyricMotion } from './useLyricMotion'
import PlayLine, { type PlayLineType } from '../components/PlayLine'

type FlatListType = FlatListProps<Line>
type Alignment = LX.AppSetting['playDetail.style.align']
const Viewport = Platform.OS == 'android' ? Animated.createAnimatedComponent(requireNativeComponent<ViewProps>('LXLyricViewport')) : Animated.View
const lineOpacity = [1, 0.56, 0.36, 0.22]

const duetAlignments = (lines: Line[]): Array<Alignment | undefined> => {
  const roles = lines.map(({ text }) => {
    const role = /^\s*([a-z\u3400-\u9fff][a-z0-9\u3400-\u9fff·' -]{0,15})[:：]/i.exec(text)?.[1].trim().toLowerCase()
    if (!role || /^(词|曲|词曲|作词|作曲|编曲|演唱|歌手|原唱|翻唱|制作人|混音|录音|和声|监制|出品|策划|发行|母带|吉他|贝斯|鼓|lyrics|composer|producer|verse|chorus)$/.test(role.replace(/\s/g, ''))) return undefined
    if (role == '合唱') return '合'
    return role
  })
  const pair = [['男', '女'], ['a', 'b'], ['v1', 'v2']].find(([a, b]) => roles.includes(a) && roles.includes(b))
  const singers = pair ?? [...new Set(roles.filter(role => role && role != '合'))]
  if (singers.length != 2) return []
  return roles.map(role => {
    if (role == '合') return 'center'
    if (role == singers[0]) return 'left'
    if (role == singers[1]) return 'right'
    return undefined
  })
}

const Interlude = ({ clock, firstTime, nextTime, align, reduced }: {
  clock: LyricClock
  firstTime?: number
  nextTime?: number
  align: Alignment
  reduced: boolean
}) => {
  const [show, setShow] = useState(false)
  const pulse = useRef(new Animated.Value(0)).current
  useEffect(() => {
    let timer: NodeJS.Timeout
    const sync = () => {
      const now = getLyricTime(clock)
      // The parser activates row zero before the first timestamp and doesn't fire again at its start.
      const intro = firstTime != null && now < firstTime
      const remaining = intro ? firstTime - now : nextTime == null ? 0 : nextTime - now - 4500
      setShow(intro ? firstTime - clock.offset > 3000 : remaining > 0)
      if (clock.playing && remaining > 0) timer = setTimeout(sync, Math.ceil(remaining / clock.rate))
    }
    sync()
    return () => { clearTimeout(timer) }
  }, [clock, firstTime, nextTime])

  const animate = show && clock.playing && !reduced
  useEffect(() => {
    if (!animate) return
    pulse.setValue(0)
    const loop = Animated.loop(Animated.timing(pulse, {
      toValue: 1, duration: 1800, easing: Easing.linear, isInteraction: false, useNativeDriver: true,
    }))
    loop.start()
    return () => { loop.stop() }
  }, [animate, pulse])

  const theme = useTheme()
  if (!show) return null
  return (
    <View pointerEvents="none" style={[styles.dots, { justifyContent: align == 'left' ? 'flex-start' : align == 'right' ? 'flex-end' : 'center' }]}>
      {[0, 0.14, 0.28].map(delay => (
        <Animated.View key={delay} style={[styles.dot, {
          backgroundColor: theme['c-primary'],
          opacity: animate ? pulse.interpolate({
            inputRange: [delay, delay + 0.36, delay + 0.72], outputRange: [0.24, 0.9, 0.24], extrapolate: 'clamp',
          }) : 0.56,
        }]} />
      ))}
    </View>
  )
}

const TimedWords = memo(({ words, clock }: { words: NonNullable<Line['words']>, clock: LyricClock }) => {
  const theme = useTheme()
  const time = useRef(new Animated.Value(getLyricTime(clock))).current
  const sung = theme.isDark ? '#ffffff' : theme['c-primary']
  const pending = theme.isDark ? 'rgba(255,255,255,0.48)' : theme['c-primary-alpha-500']
  useEffect(() => {
    const now = getLyricTime(clock)
    const end = words[words.length - 1].end
    time.setValue(now)
    if (!clock.playing || now >= end) return
    const start = Math.max(now, words[0].start)
    time.setValue(start)
    const animation = Animated.timing(time, {
      toValue: end,
      delay: (start - now) / clock.rate,
      duration: (end - start) / clock.rate,
      easing: Easing.linear,
      isInteraction: false,
      useNativeDriver: false,
    })
    animation.start()
    return () => { animation.stop() }
  }, [clock, time, words])
  return <>{words.map(({ start, end, text }, index) => {
    const color = time.interpolate({
      inputRange: [start, Math.max(start + 1, end)],
      outputRange: [pending, sung],
      extrapolate: 'clamp',
    })
    return <Animated.Text key={index} style={{ color }}>{text}</Animated.Text>
  })}</>
})

interface LineProps {
  line: Line
  lineNum: number
  position: number
  textAlign: Alignment
  reduced: boolean
  nextTime?: number
  clock?: LyricClock
  selected?: boolean
  onLayout: (lineNum: number, height: number, width: number) => void
  onPressLine: (lineNum: number, time: number) => void
}
const LrcLine = memo(({ line, lineNum, position, textAlign, reduced, nextTime, clock, selected, onLayout, onPressLine }: LineProps) => {
  const t = useI18n()
  const theme = useTheme()
  const lrcFontSize = useSettingValue('playDetail.vertical.style.lrcFontSize')
  const dist = Math.abs(position)
  const active = selected ?? (dist == 0)
  const opacity = selected == null ? lineOpacity[dist] : selected ? 1 : 0.8
  const size = lrcFontSize / 10
  const lineHeight = setSpText(size) * 1.46
  const emphasis = useRef(new Animated.Value(active ? 1 : 0.94)).current
  const depth = useRef(new Animated.Value(opacity)).current
  const shift = useRef(new Animated.Value(0)).current
  const previous = useRef(position)

  useEffect(() => {
    if (reduced || selected != null) {
      depth.setValue(opacity)
      return
    }
    const fade = Animated.timing(depth, { toValue: opacity, duration: MOTION_DURATION.fast, isInteraction: false, useNativeDriver: true })
    fade.start()
    return () => { fade.stop() }
  }, [depth, opacity, reduced, selected])

  useEffect(() => {
    if (reduced) return
    const spring = Animated.spring(emphasis, { ...MOTION_SPRING.smooth, toValue: active ? 1 : 0.94, isInteraction: false })
    spring.start()
    return () => { spring.stop() }
  }, [active, emphasis, reduced])

  useEffect(() => {
    const delta = previous.current - position
    previous.current = position
    if (reduced || selected != null || dist == 0 || dist >= 3 || Math.abs(delta) != 1) {
      shift.setValue(0)
      return
    }
    shift.setValue(delta * (dist + 1) * 2)
    const spring = Animated.spring(shift, { ...MOTION_SPRING.smooth, toValue: 0, isInteraction: false })
    spring.start()
    return () => { spring.stop() }
  }, [dist, position, reduced, selected, shift])

  const handleLayout = ({ nativeEvent }: LayoutChangeEvent) => {
    onLayout(lineNum, nativeEvent.layout.height, nativeEvent.layout.width)
  }
  const copyLine = () => {
    haptic.longPress()
    clipboardWriteText([line.text, ...line.extendedLyrics].join('\n'))
    toast(t('lyric_copied'))
  }

  // textBreakStrategy="simple" 用于解决某些设备上字体被截断的问题
  // https://stackoverflow.com/a/72822360
  return (
    <Pressable onPress={() => { onPressLine(lineNum, line.time / 1000) }} onLongPress={copyLine} onLayout={handleLayout}
      accessibilityRole={selected == null ? 'button' : 'checkbox'} accessibilityState={{ checked: selected }}
      style={[selected != null && styles.selectable, selected && { backgroundColor: theme['c-primary-alpha-900'] }]}
      accessibilityActions={[{ name: 'longpress', label: t('lyric_copy') }]}
      onAccessibilityAction={({ nativeEvent }) => { if (nativeEvent.actionName == 'longpress') copyLine() }}>
      {selected != null && (selected
        ? <AppIcon name="check-circle" size={21} color={theme['c-primary']} style={styles.marker} />
        : <View style={[styles.marker, styles.unchecked, { borderColor: theme['c-500'] }]} />)}
      <Animated.View style={[styles.line, { opacity: depth }, !reduced && { transform: [{ translateY: shift }, { scale: emphasis }] }]}>
        <Text style={{
          ...styles.lineText,
          textAlign,
          lineHeight,
        }} textBreakStrategy="simple" color={active ? theme['c-font'] : theme['c-650']} size={size}>
          {clock && line.words ? <TimedWords words={line.words} clock={clock} /> : line.text}
        </Text>
        {
          line.extendedLyrics.map((lrc, index) => {
            return (<Text style={{
              ...styles.lineTranslationText,
              textAlign,
              lineHeight: lineHeight * 0.82,
            }} textBreakStrategy="simple" key={index} color={active ? theme['c-800'] : theme['c-600']} size={size * 0.8}>{lrc}</Text>)
          })
        }
        {clock && <Interlude clock={clock} firstTime={lineNum == 0 ? line.time : undefined} nextTime={nextTime} align={textAlign} reduced={reduced} />}
      </Animated.View>
    </Pressable>
  )
})

interface Props {
  visible: boolean
  motion: LyricMotion
  bottom: number
  musicInfo: LX.Player.PlayMusic | null
  onToggleSource: () => void
}

const EmptyLyrics = ({ bottom, musicInfo, onToggleSource }: Pick<Props, 'bottom' | 'musicInfo' | 'onToggleSource'>) => {
  const t = useI18n()
  const { theme, accent, radii } = useGlassColors()
  const [loading, setLoading] = useState(false)
  const pending = useRef(false)
  useEffect(() => () => { pending.current = false }, [])

  const rematch = async() => {
    if (!musicInfo) return
    haptic.tick()
    pending.current = true
    const isCurrent = () => pending.current && playerState.playMusicInfo.musicInfo === musicInfo
    setLoading(true)
    let result: LX.Player.LyricInfo
    try {
      result = await getLyricInfo({ musicInfo, isRefresh: true })
    } catch {
      if (isCurrent()) toast(t('lyric__load_error'))
      return
    } finally {
      setLoading(false)
    }
    if (!isCurrent()) return
    if (!result.lyric) {
      toast(t('play_detail_lyrics_empty'))
      return
    }
    setMusicInfo({
      lrc: result.lyric,
      tlrc: result.tlyric ?? null,
      rlrc: result.rlyric ?? null,
      lxlrc: result.lxlyric ?? null,
      rawlrc: result.rawlrcInfo.lyric,
    })
    global.app_event.lyricUpdated()
  }

  return (
    <View style={[styles.empty, { paddingBottom: bottom }]}>
      <AppIcon name="lyrics" size={36} color={theme['c-500']} />
      <Text size={16} color={theme['c-700']}>{t('play_detail_lyrics_empty')}</Text>
      {musicInfo && <View style={styles.emptyActions}>
        <SpringPressable accessibilityRole="button" disabled={loading} accessibilityState={{ busy: loading }}
          contentStyle={styles.action} onPress={() => { void rematch() }}>
          <Glass variant="chip" radius={radii.pill} />
          {loading ? <ActivityIndicator size="small" color={accent} /> : <AppIcon name="refresh" size={19} color={accent} />}
          <Text size={14} style={styles.actionLabel}>{t('lyric_rematch')}</Text>
        </SpringPressable>
        <SpringPressable accessibilityRole="button" contentStyle={styles.action} onPress={onToggleSource}>
          <Glass variant="chip" radius={radii.pill} />
          <AppIcon name="shuffle" size={19} color={accent} />
          <Text size={14} style={styles.actionLabel}>{t('quick_toggle_source')}</Text>
        </SpringPressable>
      </View>}
    </View>
  )
}

const ToolReveal = ({ open, children }: { open: boolean, children: ReactNode }) => {
  const reduced = useReducedMotion()
  const phase = useAnimatedValue(reduced && open ? 1 : 0)
  const [mounted, setMounted] = useState(open)

  useEffect(() => {
    if (!mounted) {
      if (open) setMounted(true)
      return
    }
    if (reduced) {
      phase.setValue(open ? 1 : 0)
      setMounted(open)
      return
    }
    const animation = open
      ? Animated.spring(phase, { ...MOTION_SPRING.snappy, toValue: 1, isInteraction: false })
      : Animated.timing(phase, { toValue: 0, duration: MOTION_DURATION.instant, useNativeDriver: true, isInteraction: false })
    animation.start(({ finished }) => {
      if (finished && !open) setMounted(false)
    })
    return () => { animation.stop() }
  }, [mounted, open, phase, reduced])

  if (!mounted) return null
  return (
    <Animated.View pointerEvents={open ? 'auto' : 'none'} importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      style={{
        opacity: phase.interpolate({ inputRange: [0, 1], outputRange: [0, 1], extrapolate: 'clamp' }),
        transform: [
          { translateX: phase.interpolate({ inputRange: [0, 1], outputRange: [8, 0] }) },
          { translateY: phase.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) },
          { scale: phase.interpolate({ inputRange: [0, 1], outputRange: [0.9, 1] }) },
        ],
      }}>
      {children}
    </Animated.View>
  )
}

const offsetSeconds = (ms: number) => (ms > 0 ? '+' : '') + (ms / 1000).toFixed(1)

const OffsetBar = ({ id, offset, close }: { id: string, offset: number, close: () => void }) => {
  const t = useI18n()
  const { accent, theme, divider } = useGlassColors()
  const button = (icon: 'minus' | 'plus' | 'refresh', label: string, next: number) => {
    const disabled = Math.abs(next) > 10000 || next == offset
    const color = disabled ? theme['c-500'] : accent
    return (
      <SpringPressable haptic accessibilityRole="button" accessibilityLabel={label} disabled={disabled}
        contentStyle={[toolbar.adjust, icon != 'refresh' && toolbar.step]}
        onPress={() => {
          void setLyricOffset(id, next).catch(error => {
            console.error('Unable to save lyric offset', error)
            toast(t('metadata_edit_modal_failed'))
          })
        }}>
        <AppIcon name={icon} size={icon == 'refresh' ? 16 : 13} color={color} />
        {icon != 'refresh' && <Text size={12} color={color} style={toolbar.numeric}>0.5s</Text>}
      </SpringPressable>
    )
  }
  const value = offsetSeconds(offset)
  return (
    <View style={toolbar.offsetBar}>
      <Glass variant="chip" radius={19} />
      {button('minus', '-0.5s', offset - 500)}
      <Text size={13} style={[toolbar.numeric, toolbar.offsetValue]} numberOfLines={1} adjustsFontSizeToFit
        accessibilityLiveRegion="polite" accessibilityLabel={t('lyric_offset_value', { value })}>{value}s</Text>
      {button('plus', '+0.5s', offset + 500)}
      <View style={[toolbar.offsetDivider, { backgroundColor: divider }]} />
      {button('refresh', t('lyric_offset_reset'), 0)}
      <SpringPressable haptic accessibilityRole="button" accessibilityLabel={t('close')} contentStyle={toolbar.adjust} onPress={close}>
        <AppIcon name="close" size={16} color={theme['c-750']} />
      </SpringPressable>
    </View>
  )
}

const LyricTrigger = memo(({ open, offset, onPress }: { open: boolean, offset: number, onPress: () => void }) => {
  const t = useI18n()
  const { accent, theme } = useGlassColors()
  const translation = useSettingValue('player.isShowLyricTranslation')
  const roma = useSettingValue('player.isShowLyricRoma')
  const status = [
    translation && t('lyric_trans_short'),
    roma && t('lyric_roma_short'),
    offset != 0 && `${offsetSeconds(offset)}s`,
  ].filter(Boolean).join(' ')
  return (
    <SpringPressable haptic style={toolbar.hitArea} accessibilityRole="button" accessibilityState={{ expanded: open }}
      accessibilityLabel={`${t('now_lyrics')} ${t('nav_setting')}`} accessibilityValue={{ text: status }}
      contentStyle={[toolbar.trigger, status ? toolbar.activeTrigger : toolbar.roundTrigger]} onPress={onPress}>
      <Glass variant="chip" radius={18} />
      {!!status && <>
        <Text size={11} color={accent} style={toolbar.numeric}>{status}</Text>
        <View style={[toolbar.separatorDot, { backgroundColor: theme['c-500'] }]} />
      </>}
      <AppIcon name="sliders" size={17} color={open ? accent : theme['c-750']} />
    </SpringPressable>
  )
})

const LyricMenu = ({ offset, onOffset, onPoster }: { offset: number, onOffset?: () => void, onPoster: () => void }) => {
  const t = useI18n()
  const { theme, accent, surface, chipBorder, divider } = useGlassColors()
  const translation = useSettingValue('player.isShowLyricTranslation')
  const roma = useSettingValue('player.isShowLyricRoma')
  const toggle = (checked: boolean, label: string, title: string, onPress: () => void) => (
    <SpringPressable haptic accessibilityRole="togglebutton" accessibilityLabel={title} accessibilityState={{ checked }}
      style={styles.container} contentStyle={[toolbar.toggle, { backgroundColor: checked ? theme['c-primary-alpha-800'] : surface }]} onPress={onPress}>
      {checked && <AppIcon name="check" size={13} color={accent} />}
      <Text size={14} style={styles.actionLabel} color={checked ? accent : theme['c-800']}>{label}</Text>
    </SpringPressable>
  )
  return (
    <View style={[toolbar.menu, { borderColor: chipBorder }]}>
      <Glass variant="sheet" radius={20} live />
      <View style={toolbar.languages}>
        {toggle(translation, t('lyric_trans_short'), t('setting_play_show_translation'), () => {
          updateSetting({ 'player.isShowLyricTranslation': !translation })
          void toggleTranslation(!translation)
        })}
        {toggle(roma, t('lyric_roma_short'), t('setting_play_show_roma'), () => {
          updateSetting({ 'player.isShowLyricRoma': !roma })
          void toggleRoma(!roma)
        })}
      </View>
      <View style={[toolbar.divider, { backgroundColor: divider }]} />
      <SpringPressable haptic accessibilityRole="button" accessibilityLabel={t('lyric_offset_title')} disabled={!onOffset}
        accessibilityValue={{ text: t('lyric_offset_value', { value: offsetSeconds(offset) }) }} contentStyle={toolbar.menuAction} onPress={onOffset}>
        <AppIcon name="clock" size={17} color={offset ? accent : theme['c-750']} />
        <Text size={13} numberOfLines={1} adjustsFontSizeToFit style={styles.container}>{t('lyric_offset_title')}</Text>
        {offset != 0 && <Text size={11} style={toolbar.numeric} color={accent}>{offsetSeconds(offset)}s</Text>}
      </SpringPressable>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('lyric_poster_action')} contentStyle={toolbar.menuAction} onPress={onPoster}>
        <AppIcon name="image" size={17} color={theme['c-750']} />
        <Text size={13} numberOfLines={1} adjustsFontSizeToFit style={styles.container}>{t('lyric_poster_action')}</Text>
      </SpringPressable>
    </View>
  )
}

export default memo(({ visible, motion, bottom, musicInfo, onToggleSource }: Props) => {
  const t = useI18n()
  const { theme, accent, radii, primaryText } = useGlassColors()
  const { hidden, progress, scroll, begin, end, restore } = motion
  const viewOffset = hidden ? 0 : -bottom * 0.42
  const inset = useMemo(() => progress.interpolate({
    inputRange: [0, 1], outputRange: [Math.max(0, bottom - 22), 0],
  }), [progress, bottom])
  const lyricLines = useLrcSet()
  const { line, clock } = useLrcPlay()
  const reduced = useReducedMotion()
  const align = useSettingValue('playDetail.style.align')
  const alignments = useMemo(() => duetAlignments(lyricLines), [lyricLines])
  const activeIndex = line >= 0 && line < lyricLines.length ? line : 0
  const [tool, setTool] = useState<'menu' | 'offset' | null>(null)
  const trackId = lyricLines.length && musicInfo ? musicInfo.id : null
  const offset = useLyricOffset(trackId)
  const menuOpen = tool == 'menu'
  const toggleMenu = useCallback(() => { setTool(current => current == 'menu' ? null : 'menu') }, [])
  const [selected, setSelected] = useState<number[] | null>(null)
  const [poster, setPoster] = useState<LyricPosterData | null>(null)
  const selecting = selected != null
  const flatListRef = useRef<FlatList<Line>>(null)
  const [viewport, setViewport] = useState({ width: 0, height: 0 })
  const previousViewport = useRef(viewport)
  const playLineRef = useRef<PlayLineType>(null)
  const listLayoutInfoRef = useRef<{ spaceHeight: number, lineHeights: number[] }>({ spaceHeight: 0, lineHeights: [] })
  const isShowLyricProgressSetting = useSettingValue('playDetail.isShowLyricProgressSetting')
  const [browsing, setBrowsing] = useState(false)
  const tap = useRef<{ x: number, y: number } | null>(null)
  const resumeTimer = useRef<NodeJS.Timeout | null>(null)
  const pending = useRef(-1)

  useEffect(() => {
    if (!lyricLines.length) listLayoutInfoRef.current.lineHeights = []
    setBrowsing(false)
    setSelected(null)
    setPoster(null)
  }, [lyricLines])

  // Language switches rebuild the lines without changing the track.
  useEffect(() => { setTool(null) }, [trackId, visible, hidden])

  useEffect(() => {
    playLineRef.current?.updateLayoutInfo(listLayoutInfoRef.current)
    playLineRef.current?.updateLyricLines(clock.offset
      ? lyricLines.map(lrc => ({ ...lrc, time: Math.max(0, lrc.time - clock.offset) }))
      : lyricLines)
  }, [lyricLines, clock.offset, isShowLyricProgressSetting])

  useEffect(() => {
    if (!visible) {
      setBrowsing(false)
      setSelected(null)
    }
    restore()
    return () => {
      if (resumeTimer.current) clearTimeout(resumeTimer.current)
    }
  }, [visible, lyricLines, restore])

  useEffect(() => {
    playLineRef.current?.setVisible(browsing)
  }, [browsing])

  // Keep the next page aligned for a swipe, but only animate lines on screen.
  useEffect(() => {
    if (browsing || selecting || !lyricLines.length || !viewport.height) return
    const resized = previousViewport.current != viewport
    previousViewport.current = viewport
    const frame = requestAnimationFrame(() => {
      flatListRef.current?.scrollToIndex({ index: activeIndex, animated: visible && !reduced && !resized, viewPosition: 0.42, viewOffset })
    })
    return () => {
      cancelAnimationFrame(frame)
      pending.current = -1
    }
  }, [browsing, selecting, activeIndex, lyricLines, visible, reduced, viewOffset, viewport])

  const handleScrollBeginDrag: FlatListType['onScrollBeginDrag'] = ({ nativeEvent }) => {
    if (selecting) return
    if (menuOpen) setTool(null)
    tap.current = null
    if (bottom > 0) begin(nativeEvent.contentOffset.y)
    if (resumeTimer.current) clearTimeout(resumeTimer.current)
    setBrowsing(true)
  }

  const onScrollEndDrag: FlatListType['onScrollEndDrag'] = ({ nativeEvent }) => {
    if (selecting) return
    if (bottom > 0) end(nativeEvent.contentOffset.y)
    resumeTimer.current = setTimeout(() => { setBrowsing(false) }, 4500)
  }

  const backToCurrent = useCallback(() => {
    haptic.tick()
    if (resumeTimer.current) clearTimeout(resumeTimer.current)
    setBrowsing(false)
  }, [])

  // A seek can jump past the rows measured so far. Move the list near the
  // destination first, then center the line once its real height is known.
  const handleScrollToIndexFailed: FlatListType['onScrollToIndexFailed'] = ({ index, averageItemLength }) => {
    pending.current = index
    flatListRef.current?.scrollToOffset({ offset: index * averageItemLength, animated: false })
  }

  const handleLineLayout = useCallback<LineProps['onLayout']>((lineNum, height) => {
    listLayoutInfoRef.current.lineHeights[lineNum] = height
    playLineRef.current?.updateLayoutInfo(listLayoutInfoRef.current)
    if (pending.current == lineNum) {
      requestAnimationFrame(() => {
        if (pending.current != lineNum) return
        pending.current = -1
        flatListRef.current?.scrollToIndex({ index: lineNum, animated: false, viewPosition: 0.42, viewOffset })
      })
    }
  }, [viewOffset])

  const handleViewportLayout = useCallback(({ nativeEvent }: LayoutChangeEvent) => {
    setViewport(nativeEvent.layout)
    listLayoutInfoRef.current.spaceHeight = nativeEvent.layout.height
    playLineRef.current?.updateLayoutInfo(listLayoutInfoRef.current)
  }, [])

  const handlePlayLine = useCallback((time: number) => {
    backToCurrent()
    global.app_event.setProgress(time)
  }, [backToCurrent])

  const handleTapLine = useCallback((index: number, time: number) => {
    if (selected) {
      if (!selected.includes(index) && selected.length == 6) {
        toast(t('lyric_poster_select_tip'))
        return
      }
      haptic.tick()
      setSelected(selected.includes(index) ? selected.filter(i => i != index) : [...selected, index])
      return
    }
    if (hidden) {
      restore()
      return
    }
    handlePlayLine(Math.max(0, time - clock.offset / 1000))
  }, [clock.offset, handlePlayLine, hidden, restore, selected, t])

  const selectLines = useCallback(() => {
    backToCurrent()
    restore()
    setTool(null)
    setSelected([])
    toast(t('lyric_poster_select_tip'))
  }, [backToCurrent, restore, t])

  const renderItem: FlatListType['renderItem'] = ({ item, index }) => {
    return (
      <LrcLine line={item} lineNum={index} position={Math.max(-3, Math.min(3, index - activeIndex))}
        textAlign={alignments[index] ?? align} reduced={reduced || !visible} nextTime={lyricLines[index + 1]?.time}
        clock={visible && !selecting && activeIndex == index ? clock : undefined} selected={selected?.includes(index)}
        onLayout={handleLineLayout} onPressLine={handleTapLine} />
    )
  }
  const getkey: FlatListType['keyExtractor'] = (item, index) => `${index}${item.text}`

  // Reserve enough room to center the first and last lines even in a tall, narrow pane.
  const spaceComponent = useMemo(() => <View style={{ height: viewport.height }} />, [viewport.height])

  const showSeekLine = isShowLyricProgressSetting && browsing
  const onScroll = useMemo(() => Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], {
    useNativeDriver: true,
    listener: showSeekLine
      ? (e: NativeSyntheticEvent<NativeScrollEvent>) => { playLineRef.current?.updateScrollInfo(e.nativeEvent) }
      : undefined,
  }), [showSeekLine, scroll])

  if (!lyricLines.length) return <EmptyLyrics key={musicInfo?.id} bottom={bottom} musicInfo={musicInfo} onToggleSource={onToggleSource} />

  // Move the clip edge and its contents in opposite directions. No row
  // changes position or needs a new layout while the controls move.
  return (
    <View style={styles.viewport} onTouchStart={menuOpen ? () => { setTool(null) } : undefined}>
      <Viewport style={[styles.clip, { transform: [{ translateY: Animated.multiply(inset, -1) }] }]}>
        <Animated.View style={[styles.container, { transform: [{ translateY: inset }] }]}>
          <Animated.FlatList
            onLayout={handleViewportLayout}
            data={lyricLines}
            renderItem={renderItem}
            keyExtractor={getkey}
            style={styles.list}
            ref={flatListRef}
            showsVerticalScrollIndicator={false}
            ListHeaderComponent={spaceComponent}
            ListFooterComponent={spaceComponent}
            onTouchStart={({ nativeEvent }) => {
              tap.current = hidden ? { x: nativeEvent.pageX, y: nativeEvent.pageY } : null
            }}
            onTouchEnd={({ nativeEvent }) => {
              const origin = tap.current
              if (origin && Math.hypot(nativeEvent.pageX - origin.x, nativeEvent.pageY - origin.y) < 8) restore()
            }}
            onScrollBeginDrag={handleScrollBeginDrag}
            onScrollEndDrag={onScrollEndDrag}
            fadingEdgeLength={100}
            initialNumToRender={Math.max(line + 10, 10)}
            onScrollToIndexFailed={handleScrollToIndexFailed}
            onScroll={onScroll}
            scrollEventThrottle={16}
          />
          {isShowLyricProgressSetting && <PlayLine ref={playLineRef} onPlayLine={handlePlayLine} />}
        </Animated.View>
      </Viewport>
      <Animated.View pointerEvents={hidden ? 'none' : 'box-none'} importantForAccessibility={hidden ? 'no-hide-descendants' : 'auto'}
        onTouchStart={menuOpen ? event => { event.stopPropagation() } : undefined}
        style={[toolbar.root, {
          bottom: bottom > 0 ? 40 : 12,
          transform: [{ translateY: Animated.multiply(inset, -1) }],
          opacity: progress.interpolate({ inputRange: [0, 0.8], outputRange: [1, 0], extrapolate: 'clamp' }),
        }]}>
        <ToolReveal open={menuOpen}>
          <LyricMenu offset={offset} onOffset={trackId ? () => { setTool('offset') } : undefined} onPoster={selectLines} />
        </ToolReveal>
        <View pointerEvents="box-none" style={toolbar.row}>
          {browsing && tool == null && <SpringPressable accessibilityRole="button" contentStyle={styles.action} onPress={backToCurrent}>
            <Glass variant="chip" radius={radii.pill} />
            <AppIcon name="lyrics" size={18} color={accent} />
            <Text size={14} style={styles.actionLabel}>{t('lyric_back_current')}</Text>
          </SpringPressable>}
          {selected
            ? <View style={styles.toggles}>
                <Glass variant="chip" radius={radii.pill} />
                <SpringPressable accessibilityRole="button" contentStyle={styles.action} onPress={() => { setSelected(null) }}>
                  <Text size={14}>{t('cancel')}</Text>
                </SpringPressable>
                <SpringPressable accessibilityRole="button" disabled={!selected.length}
                  contentStyle={[styles.action, styles.generate, { backgroundColor: selected.length ? accent : theme['c-300'] }]}
                  onPress={() => {
                    const { name, singer, pic } = playerState.musicInfo
                    const lines = [...selected].sort((a, b) => a - b).map(index => lyricLines[index].text)
                    setPoster({ kind: 'lyric', title: name, singer, pic, lines })
                  }}>
                  <Text size={14} color={primaryText} style={styles.actionLabel}>{t('lyric_poster_done', { count: selected.length })}</Text>
                </SpringPressable>
              </View>
            : tool == 'offset' && trackId
              ? <ToolReveal open><OffsetBar id={trackId} offset={offset} close={() => { setTool(null) }} /></ToolReveal>
              : <LyricTrigger open={menuOpen} offset={offset} onPress={toggleMenu} />}
        </View>
      </Animated.View>
      <SharePosterModal visible={!!poster} data={poster} onClose={() => { setPoster(null) }} />
      <Animated.View pointerEvents={hidden ? 'auto' : 'none'} importantForAccessibility={hidden ? 'auto' : 'no-hide-descendants'}
        style={[styles.restore, { opacity: progress.interpolate({ inputRange: [0.82, 1], outputRange: [0, 1], extrapolate: 'clamp' }) }]}>
        <Pressable onPress={restore} accessibilityRole="button" accessibilityLabel={t('now_show_controls')} style={styles.handle}>
          <View style={[styles.pill, { backgroundColor: theme['c-500'] }]} />
        </Pressable>
      </Animated.View>
    </View>
  )
})

const styles = createStyle({
  container: { flex: 1 },
  viewport: { flex: 1, overflow: 'hidden', paddingBottom: 22 },
  clip: { flex: 1, overflow: 'hidden' },
  list: { flex: 1, paddingHorizontal: 20 },
  restore: { position: 'absolute', bottom: 0, alignSelf: 'center' },
  handle: { width: 84, height: 44, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 12 },
  pill: { width: 34, height: 4, borderRadius: 2 },
  line: {
    paddingTop: 10,
    paddingBottom: 10,
    // opacity: 0,
  },
  dots: { position: 'absolute', bottom: 0, left: 0, right: 0, flexDirection: 'row', gap: 5 },
  dot: { width: 5, height: 5, borderRadius: 3 },
  selectable: { paddingHorizontal: 28, justifyContent: 'center', borderRadius: 14 },
  marker: { position: 'absolute', left: 5 },
  unchecked: { width: 17, height: 17, marginLeft: 2, borderRadius: 9, borderWidth: 1.5 },
  generate: { borderRadius: 21 },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10 },
  emptyActions: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 10, paddingTop: 6 },
  action: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', minHeight: 42, paddingHorizontal: 14, gap: 6 },
  actionLabel: { fontWeight: '600' },
  toggles: { flexDirection: 'row', alignItems: 'center', padding: 3, gap: 2 },
  lineText: {
    fontFamily: 'sans-serif-medium',
    letterSpacing: 0.45,
    textAlign: 'center',
    // fontSize: 16,
    // lineHeight: 20,
    // paddingTop: 5,
    // paddingBottom: 5,
    // opacity: 0,
  },
  lineTranslationText: {
    fontFamily: 'sans-serif',
    letterSpacing: 0.3,
    textAlign: 'center',
    // fontSize: 13,
    // lineHeight: 17,
    paddingTop: 5,
    // paddingBottom: 5,
  },
})

// Keep the glass geometry and sub-dp dividers independent of the lyric font scale.
const toolbar = StyleSheet.create({
  numeric: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  offsetBar: { height: 38, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 4 },
  adjust: { height: 38, minWidth: 34, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  step: { minWidth: 52, paddingHorizontal: 5 },
  offsetValue: { width: 54, textAlign: 'center' },
  offsetDivider: { width: 0.5, height: 15, marginHorizontal: 3 },
  root: { position: 'absolute', left: 16, right: 12, alignItems: 'flex-end', gap: 4 },
  row: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'flex-end', alignItems: 'center', gap: 8 },
  hitArea: { height: 44, paddingHorizontal: 4, justifyContent: 'center' },
  trigger: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  roundTrigger: { width: 36, height: 36 },
  activeTrigger: { height: 34, paddingHorizontal: 10 },
  separatorDot: { width: 2.5, height: 2.5, borderRadius: 1.25 },
  menu: { width: 196, marginRight: 4, borderRadius: 20, borderWidth: 0.75, padding: 9, paddingBottom: 5 },
  languages: { flexDirection: 'row', gap: 6 },
  toggle: { height: 34, borderRadius: 17, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 4 },
  divider: { height: 0.5, marginHorizontal: 6, marginTop: 9, marginBottom: 3 },
  menuAction: { flexDirection: 'row', alignItems: 'center', height: 38, paddingHorizontal: 7, gap: 8 },
})
