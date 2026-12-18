import { memo, useCallback } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'

import { playNext, playPrev, togglePlay } from '@/core/player/player'
import { useProgress } from '@/store/player/hook'

import { NEW_UI_PLAYER_NO_SONG } from '@/newui/const'
import { useFavoriteToggle } from '@/newui/hooks/useFavoriteToggle'
// 直连具体 hook（不走 @/newui/hooks 桶口）
import { useNowPlaying } from '@/newui/hooks/useNowPlaying'
import { useSafeArea } from '@/newui/hooks/useSafeArea'
import { FONT_SIZE, FONT_WEIGHT, LETTER_SPACING, WIDE_BAR, useTheme } from '@/newui/theme'

import { Art } from '../Art'
import { PcButton } from '../PcButton'
import { SeekControl } from '../SeekControl'

export interface PlaybackBarProps {
  /** 打开整屏播放页（点封面 / 曲目信息） */
  onOpenPlayer: () => void
}

/**
 * 宽屏底部通栏播放条（横屏 / 车机 / PAD）：
 * 左曲目信息、中传输 + 进度、右收藏；只复用现有能力，不新增功能入口。
 * 手机竖屏仍用底部 Tab 栏中央播放圈，不会挂载本组件。
 */
export const PlaybackBar = memo(({ onOpenPlayer }: PlaybackBarProps) => {
  const theme = useTheme()
  const { bottom } = useSafeArea()
  const nowPlaying = useNowPlaying()
  const { nowPlayTime, maxPlayTime, nowPlayTimeStr, maxPlayTimeStr } = useProgress()
  const favorite = useFavoriteToggle()

  const ratio = maxPlayTime > 0 ? Math.min(nowPlayTime / maxPlayTime, 1) : 0

  const handleSeekCommit = useCallback(
    (next: number) => {
      if (maxPlayTime > 0) global.app_event.setProgress(next * maxPlayTime)
    },
    [maxPlayTime],
  )
  const handlePrev = useCallback(() => { void playPrev() }, [])
  const handleNext = useCallback(() => { void playNext() }, [])
  const handleOpenPlayer = useCallback(() => {
    if (nowPlaying.hasSong) onOpenPlayer()
  }, [nowPlaying.hasSong, onOpenPlayer])

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: WIDE_BAR.paddingY,
          paddingBottom: bottom + WIDE_BAR.paddingY,
          paddingHorizontal: WIDE_BAR.paddingX,
          backgroundColor: theme.colors.bgSoft,
          borderTopColor: theme.colors.line,
        },
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={nowPlaying.hasSong ? '打开播放页' : NEW_UI_PLAYER_NO_SONG}
        disabled={!nowPlaying.hasSong}
        onPress={handleOpenPlayer}
        style={({ pressed }) => [styles.left, pressed && styles.pressed]}
      >
        <Art
          width={WIDE_BAR.artSize}
          height={WIDE_BAR.artSize}
          radius={WIDE_BAR.artRadius}
          seed={`album:${nowPlaying.album || nowPlaying.title}`}
          imageUri={nowPlaying.picUrl ?? undefined}
          icon="play"
        />
        <View style={styles.meta}>
          <Text numberOfLines={1} style={[styles.title, { color: theme.colors.text }]}>
            {nowPlaying.hasSong ? nowPlaying.title : NEW_UI_PLAYER_NO_SONG}
          </Text>
          {nowPlaying.hasSong && (
            <Text numberOfLines={1} style={[styles.artist, { color: theme.colors.text3 }]}>
              {nowPlaying.singer}
            </Text>
          )}
        </View>
      </Pressable>
      <View style={styles.center}>
        <View style={styles.transport}>
          <PcButton
            kind="ghost"
            name="prev"
            onPress={handlePrev}
            accessibilityLabel="上一曲"
            style={styles.ghost}
          />
          <PcButton
            kind="main"
            name={nowPlaying.playing ? 'pause' : 'play'}
            onPress={togglePlay}
            accessibilityLabel={nowPlaying.playing ? '暂停' : '播放'}
            style={styles.main}
          />
          <PcButton
            kind="ghost"
            name="next"
            onPress={handleNext}
            accessibilityLabel="下一曲"
            style={styles.ghost}
          />
        </View>
        <View style={styles.progressRow}>
          <Text style={[styles.time, { color: theme.colors.text3 }]}>
            {nowPlaying.hasSong ? nowPlayTimeStr : '00:00'}
          </Text>
          <SeekControl ratio={ratio} onCommit={handleSeekCommit} style={styles.seek} />
          <Text style={[styles.time, { color: theme.colors.text3 }]}>
            {nowPlaying.hasSong ? maxPlayTimeStr : '00:00'}
          </Text>
        </View>
      </View>
      <View style={styles.right}>
        <PcButton
          kind="fav"
          name="heart"
          active={favorite.loved}
          onPress={favorite.toggle}
          accessibilityLabel={favorite.loved ? '取消收藏' : '收藏'}
        />
      </View>
    </View>
  )
})

PlaybackBar.displayName = 'NewUiPlaybackBar'

const styles = StyleSheet.create({
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: WIDE_BAR.gap,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  left: {
    width: WIDE_BAR.leftWidth,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  pressed: {
    opacity: 0.72,
  },
  meta: {
    flex: 1,
    minWidth: 0,
    gap: WIDE_BAR.metaGap,
  },
  title: {
    fontSize: WIDE_BAR.titleSize,
    fontWeight: FONT_WEIGHT.semibold,
    letterSpacing: LETTER_SPACING.normal,
  },
  artist: {
    fontSize: WIDE_BAR.artistSize,
  },
  center: {
    flex: 1,
    minWidth: 0,
  },
  transport: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: WIDE_BAR.transportGap,
    height: WIDE_BAR.mainSize,
  },
  ghost: {
    width: WIDE_BAR.transportSize,
    height: WIDE_BAR.transportSize,
    borderRadius: WIDE_BAR.transportSize / 2,
  },
  main: {
    width: WIDE_BAR.mainSize,
    height: WIDE_BAR.mainSize,
    borderRadius: WIDE_BAR.mainSize / 2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: WIDE_BAR.seekGap,
  },
  time: {
    fontSize: FONT_SIZE.caption,
    fontVariant: ['tabular-nums'],
  },
  seek: {
    flex: 1,
  },
  right: {
    width: WIDE_BAR.rightWidth,
    alignItems: 'flex-end',
  },
})
