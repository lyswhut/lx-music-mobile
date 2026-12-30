import { memo, useEffect, useRef } from 'react'
import { Image, ScrollView, StyleSheet, View } from 'react-native'
import { cardFadeImage } from '@/resources/images'
import { useDockInset } from '@/components/BottomDock'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { type Source } from '@/store/hotSearch/state'
import { useSettingValue } from '@/store/setting/hook'
import GenreArt, { genres } from '../../GenreArt'
import HistorySearch, { type HistorySearchType } from './HistorySearch'
import HotSearch from './HotSearch'

const Categories = ({ onPress }: { onPress: (word: string) => void }) => {
  const t = useI18n()
  return (
    <View>
      <Text size={21} style={styles.title}>{t('search_browse')}</Text>
      <View style={styles.grid}>
        {genres.map((genre, index) => {
          const name = t(`search_genre_${genre}`)
          return (
            <SpringPressable
              key={genre}
              style={styles.tileWrap}
              contentStyle={styles.tile}
              scaleTo={0.96}
              onPress={() => { onPress(name) }}
              accessibilityRole="button"
              accessibilityLabel={name}
            >
              <GenreArt index={index} />
              <Image source={cardFadeImage} resizeMode="stretch" style={styles.shade} />
              <Text numberOfLines={1} size={17} color="#fff" style={styles.label}>{name}</Text>
            </SpringPressable>
          )
        })}
      </View>
    </View>
  )
}

interface Props {
  top: number
  source: Source
  editing: boolean
  onSearch: (keyword: string) => void
  onCategory: (keyword: string) => void
}

export default memo(({ top, source, editing, onSearch, onCategory }: Props) => {
  const history = useRef<HistorySearchType>(null)
  const showHot = useSettingValue('search.isShowHotSearch')
  const showHistory = useSettingValue('search.isShowHistorySearch')
  const inset = useDockInset()
  const scroll = useRef<ScrollView>(null)

  useEffect(() => { history.current?.show() }, [showHistory])
  useEffect(() => { scroll.current?.scrollTo({ y: 0, animated: false }) }, [editing])

  return (
    <ScrollView
      ref={scroll}
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode="on-drag"
      showsVerticalScrollIndicator={false}
      contentContainerStyle={{ paddingHorizontal: 20, paddingTop: top + 10, paddingBottom: inset + 20 }}
    >
      {!editing && <Categories onPress={onCategory} />}
      {showHistory && <HistorySearch ref={history} onSearch={onSearch} />}
      {showHot && <HotSearch key={source} source={source} onSearch={onSearch} />}
      {editing && <Categories onPress={onCategory} />}
    </ScrollView>
  )
})

const styles = StyleSheet.create({
  title: { fontWeight: '800', marginTop: 8, marginBottom: 14, letterSpacing: -0.4 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  tileWrap: { flexGrow: 1, flexBasis: '46%' },
  tile: {
    borderRadius: 16,
    aspectRatio: 1.66,
    overflow: 'hidden',
    justifyContent: 'flex-end',
    backgroundColor: '#565563',
    elevation: 4,
    shadowColor: '#1b1726',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.14,
    shadowRadius: 8,
  },
  shade: { ...StyleSheet.absoluteFillObject, width: '100%', height: '100%', opacity: 0.58 },
  label: { marginHorizontal: 14, marginBottom: 12, fontWeight: '800', letterSpacing: -0.25 },
})
