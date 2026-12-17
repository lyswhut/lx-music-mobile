import { createContext, memo, useContext, useState } from 'react'
import { StyleSheet, View } from 'react-native'
import AppIcon from '@/components/common/AppIcon'
import { useGlassColors } from '@/components/common/Glass'
import Image from '@/components/common/Image'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useLayout } from '@/utils/hooks'
import { setSpText } from '@/utils/pixelRatio'
import { type Comment } from '../utils'
import CommentImage from './CommentImage'

export const HotCommentsContext = createContext(false)
const HIGH_LIKES = 100
const COLLAPSED_LINES = 8
const BODY_SIZE = 15

const CommentBody = memo(({ text }: { text: string }) => {
  const [expanded, setExpanded] = useState(false)
  const [canExpand, setCanExpand] = useState(false)
  const { accent } = useGlassColors()
  const t = useI18n()
  return (
    <>
      <Text
        selectable
        size={BODY_SIZE}
        style={{ lineHeight: setSpText(BODY_SIZE) * 1.5 }}
        numberOfLines={expanded ? undefined : COLLAPSED_LINES}
        onTextLayout={({ nativeEvent }) => { setCanExpand(nativeEvent.lines.length > COLLAPSED_LINES) }}
      >{text}</Text>
      {canExpand && (
        <SpringPressable
          accessibilityRole="button"
          accessibilityState={{ expanded }}
          style={styles.toggle}
          hitSlop={6}
          onPress={() => { setExpanded(!expanded) }}
        >
          <Text size={13} color={accent} style={styles.name}>{t(expanded ? 'comment_hide_text' : 'comment_show_text')}</Text>
        </SpringPressable>
      )}
    </>
  )
})

const CommentFloor = memo(({ comment, isReply = false }: {
  comment: Comment
  isReply?: boolean
}) => {
  const { theme, accent, divider, cardBg, surface } = useGlassColors()
  const hot = useContext(HotCommentsContext)
  const highlighted = hot && comment.likedCount != null && comment.likedCount >= HIGH_LIKES
  const [isAvatarError, setIsAvatarError] = useState(false)
  const { onLayout, width } = useLayout()
  const t = useI18n()
  const metadata = [comment.timeStr, comment.location && t('location', { location: comment.location })].filter(Boolean).join(' · ')

  return (
    <View style={!isReply && [styles.card, { backgroundColor: cardBg, borderColor: divider }]}>
      <View style={styles.info}>
        <Image
          url={comment.avatar && !isAvatarError ? comment.avatar : require('@/resources/images/defaultUser.jpg')}
          onError={() => { setIsAvatarError(true) }}
          style={[styles.avatar, isReply && styles.replyAvatar, { borderColor: divider }]}
        />
        <View style={styles.author}>
          <Text selectable numberOfLines={1} size={isReply ? 13 : 15} style={styles.name}>{comment.userName}</Text>
          {!!metadata && <Text numberOfLines={1} size={12} color={theme['c-650']}>{metadata}</Text>}
        </View>
        {comment.likedCount != null && (
          <View style={[styles.like, highlighted && {
            backgroundColor: theme['c-primary-alpha-900'],
            borderColor: theme['c-primary-alpha-800'],
          }]}>
            <AppIcon
              name="heart"
              filled={highlighted}
              color={highlighted ? accent : theme['c-650']}
              size={14}
              style={highlighted && [styles.glow, { textShadowColor: theme['c-primary-alpha-500'] }]}
            />
            <Text size={12} color={highlighted ? accent : theme['c-750']} style={styles.likedCount}>{comment.likedCount}</Text>
          </View>
        )}
      </View>
      <View style={isReply && styles.replyBody}>
        <CommentBody text={comment.text} />
        {!!comment.images?.length && (
          <View style={styles.images} onLayout={onLayout}>
            {comment.images.map((url, index) => <CommentImage key={String(index)} url={url} maxWidth={width} />)}
          </View>
        )}
      </View>
      {!!comment.reply?.length && (
        <View style={[styles.replies, { backgroundColor: surface, borderLeftColor: theme['c-primary-alpha-800'] }]}>
          {comment.reply.map((reply, index) => (
            <View key={reply.id}>
              {index > 0 && <View style={[styles.divider, { backgroundColor: divider }]} />}
              <CommentFloor comment={reply} isReply />
            </View>
          ))}
        </View>
      )}
    </View>
  )
})

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 18,
    paddingHorizontal: 18,
    paddingVertical: 16,
  },
  info: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 10 },
  avatar: { width: 38, height: 38, borderRadius: 19, borderWidth: StyleSheet.hairlineWidth },
  replyAvatar: { width: 28, height: 28, borderRadius: 14 },
  author: { flex: 1, gap: 2 },
  name: { fontWeight: '600' },
  toggle: { marginTop: 8, alignSelf: 'flex-end' },
  like: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    paddingVertical: 5,
    paddingHorizontal: 9,
  },
  glow: { textShadowOffset: { width: 0, height: 0 }, textShadowRadius: 6 },
  likedCount: { fontWeight: '600', fontVariant: ['tabular-nums'] },
  images: { marginTop: 8, flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  replies: { marginTop: 14, marginLeft: 12, padding: 12, borderRadius: 12, borderLeftWidth: 2 },
  replyBody: { marginLeft: 38 },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 38, marginVertical: 12 },
})

export default CommentFloor
