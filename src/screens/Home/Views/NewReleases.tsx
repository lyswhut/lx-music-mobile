import { useEffect, useRef } from 'react'
import { StyleSheet, View } from 'react-native'
import Text from '@/components/common/Text'
import { NEW_RELEASES } from '@/core/leaderboard'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'
import MusicList, { type MusicListType } from './Leaderboard/MusicList'
import PlayAll from './Leaderboard/PlayAll'

export default () => {
  const list = useRef<MusicListType>(null)
  const theme = useTheme()
  const t = useI18n()

  useEffect(() => {
    list.current?.loadList('wy', NEW_RELEASES)
  }, [])

  return (
    <>
      <View style={styles.header}>
        <Text size={14} numberOfLines={1} color={theme['c-750']} style={styles.title}>{t('source_wy')} · {t('charts_new')}</Text>
        <PlayAll id={NEW_RELEASES} />
      </View>
      <MusicList ref={list} />
    </>
  )
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', marginHorizontal: 20, gap: 8, minHeight: 41 },
  title: { flex: 1, fontWeight: '500' },
})
