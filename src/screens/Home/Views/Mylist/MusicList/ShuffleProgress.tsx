import { useState, useEffect, useRef } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { useActiveListId, useMyList } from '@/store/list/hook'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { getListMusics } from '@/core/list'
import { resetShuffle, shuffleProgress, subscribeShuffle } from '@/core/player/shuffle'
import { Icon } from '@/components/common/Icon'
import Text from '@/components/common/Text'
import ConfirmAlert, { type ConfirmAlertType } from '@/components/common/ConfirmAlert'
import { createStyle } from '@/utils/tools'

export default () => {
  const id = useActiveListId()
  const lists = useMyList()
  const theme = useTheme()
  const t = useI18n()
  const dialog = useRef<ConfirmAlertType>(null)
  const [progress, setProgress] = useState<ReturnType<typeof shuffleProgress> & { id: string }>()
  useEffect(() => {
    if (!id) return
    let active = true
    const update = (listId: string) => {
      if (active && id == listId) setProgress({ id, ...shuffleProgress(id) })
    }
    const unsubscribe = subscribeShuffle(update)
    void getListMusics(id).then(() => { update(id) }).catch(() => { if (active) setProgress(undefined) })
    return () => {
      active = false
      unsubscribe()
    }
  }, [id])

  if (!id || progress?.id != id) return null
  const { played, failed, skipped, remaining } = progress
  const done = played + failed + skipped
  const total = done + remaining
  if (!total) return null
  const color = theme['c-primary-font']
  const details = [
    [t('shuffle_total'), total], [t('shuffle_played'), played], [t('shuffle_remaining'), remaining],
    [t('shuffle_skipped'), skipped], [t('shuffle_failed'), failed],
  ]
  return (
    <View>
      <TouchableOpacity accessibilityRole="button" style={styles.bar} onPress={() => dialog.current?.setVisible(true)}>
        <Icon name="list-random" color={color} size={13} />
        <Text color={color} size={12} style={{ flex: 1, marginHorizontal: 10 }} numberOfLines={1}>
          {t('shuffle_played')} {played}  ·  {t('shuffle_remaining')} {remaining}  ·  {Math.floor(done * 100 / total)}%
        </Text>
        <Icon name="dots-vertical" color={color} size={12} />
      </TouchableOpacity>
      <ConfirmAlert key={id} ref={dialog} title={t('play_list_shuffle')} cancelText={t('close')}
        confirmText={t('shuffle_reset')} onConfirm={() => {
          resetShuffle(id)
          dialog.current?.setVisible(false)
        }}>
        <Text numberOfLines={1}>{lists.find(l => l.id == id)?.name ?? t('list_name_temp')}</Text>
        <View style={{ backgroundColor: theme['c-border-background'], marginVertical: 12 }}>
          <View style={{ height: 3, width: `${done * 100 / total}%`, backgroundColor: color }} />
        </View>
        {details.map(([label, value]) => (
          <View key={label} style={styles.detail}>
            <Text size={14}>{label}</Text><Text size={14} color={color}>{value}</Text>
          </View>
        ))}
      </ConfirmAlert>
    </View>
  )
}

const styles = createStyle({
  bar: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 15, minHeight: 32 },
  detail: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
})
