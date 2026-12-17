import { memo, type ReactNode } from 'react'
import { Image as RNImage, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import Image, { defaultHeaders } from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import StatusBar from '@/components/common/StatusBar'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { pop } from '@/navigation'
import { useStatusbarHeight } from '@/store/common/hook'
import commonState from '@/store/common/state'
import { coverUrl } from '@/utils/cover'
import { haptic } from '@/utils/haptics'
import { useSafeAreaInsets } from '@/utils/windowSizeTools'

export const HeaderButton = ({ icon, label, onPress }: {
  icon: 'back' | 'refresh'
  label: string
  onPress: () => void
}) => {
  const { chipBorder } = useGlassColors()
  return (
    <SpringPressable
      contentStyle={[styles.button, { borderColor: chipBorder }]}
      scaleTo={0.88}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      onPress={() => {
        haptic.tick()
        onPress()
      }}
    >
      <Glass radius={22} variant="chip" live />
      <AppIcon name={icon} size={icon == 'back' ? 23 : 20} />
    </SpringPressable>
  )
}

export default memo(({ musicInfo, children }: {
  musicInfo: LX.Music.MusicInfo | null
  children: ReactNode
}) => {
  const t = useI18n()
  const statusBarHeight = useStatusbarHeight()
  const { left, right } = useSafeAreaInsets()
  const { theme, chipBorder, chipBg } = useGlassColors()
  const picUrl = coverUrl(musicInfo?.meta.picUrl, 220)
  const artUri = picUrl?.startsWith('/') ? `file://${picUrl}` : picUrl

  return (
    <View style={[styles.header, { paddingTop: statusBarHeight + 8, paddingLeft: left, paddingRight: right }]}>
      <StatusBar />
      <Backdrop pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: theme['c-main-background'] }]}>
        {artUri
          ? <RNImage source={{ uri: artUri, headers: defaultHeaders }} resizeMode="cover" blurRadius={40} style={styles.ambientArt} />
          : <View style={[StyleSheet.absoluteFill, { backgroundColor: theme['c-primary-alpha-900'] }]} />}
        <RNImage source={cardFadeImage} resizeMode="stretch" fadeDuration={0} style={[styles.fade, { tintColor: theme['c-main-background'] }]} />
        <RNImage source={cardFadeImage} resizeMode="stretch" fadeDuration={0} style={[styles.fade, styles.bottomFade, { tintColor: theme['c-main-background'] }]} />
      </Backdrop>
      <View style={styles.row}>
        <HeaderButton icon="back" label={t('back')} onPress={() => { void pop(commonState.componentIds.comment!) }} />
        {!!picUrl && (
          <View style={[styles.frame, { borderColor: chipBorder, backgroundColor: chipBg }]}>
            <Image url={picUrl} style={styles.cover} />
          </View>
        )}
        <View style={styles.track}>
          <Text accessibilityRole="header" numberOfLines={1} size={18} style={styles.title}>
            {musicInfo ? musicInfo.name : t('play_detail_comments')}
          </Text>
          {!!musicInfo?.singer && <Text numberOfLines={1} size={14} color={theme['c-650']}>{musicInfo.singer}</Text>}
        </View>
      </View>
      {children}
    </View>
  )
})

const styles = StyleSheet.create({
  header: { gap: 14, paddingBottom: 10 },
  ambientArt: { width: '100%', height: '100%', opacity: 0.24 },
  fade: { position: 'absolute', bottom: 0, width: '100%', height: '90%' },
  bottomFade: { height: '35%' },
  row: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 },
  button: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth * 1.5,
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    elevation: 2,
    shadowColor: '#1b1726',
  },
  frame: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 2,
    elevation: 4,
    shadowColor: '#1b1726',
  },
  cover: { width: 50, height: 50, borderRadius: 14 },
  track: { flex: 1, gap: 3 },
  title: { fontWeight: '700', letterSpacing: -0.2 },
})
