import { useEffect, useState } from 'react'
import { View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { type Source } from '@/store/hotSearch/state'
import Button from '@/components/common/Button'
import { getList } from '@/core/hotSearch'
import Text from '@/components/common/Text'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'

interface ListProps {
  source: Source
  onSearch: (keyword: string) => void
}

const pendingRows = Array<null>(10).fill(null)
const widths = [88, 62, 104, 78, 96, 65, 99, 82, 60, 91]

export default ({ source, onSearch }: ListProps) => {
  const [list, setList] = useState<string[]>()
  const t = useI18n()
  const theme = useTheme()
  const [page, setPage] = useState(0)
  useEffect(() => { void getList(source).then(setList) }, [source])

  if (list && !list.length) return null
  const items = list ? list.slice(page * 10, (page + 1) * 10) : pendingRows
  const rows = Math.ceil(items.length / 2)
  return (
    <View>
      <View style={styles.heading}>
        <Text style={styles.title} size={20}>{t('search_hot_search')}</Text>
        {list && list.length > 10
          ? <Button style={styles.more} onPress={() => { setPage((page + 1) % Math.ceil(list.length / 10)) }}>
              <MaterialIcons name="refresh" size={16} color={theme['c-650']} />
              <Text color={theme['c-650']} size={13}>{t('search_next_page')}</Text>
            </Button>
          : null}
      </View>
      <View style={styles.list}>
        {[items.slice(0, rows), items.slice(rows)].map((column, i) => (
          <View style={styles.column} key={i}>
            {column.map((keyword, j) => {
              const rank = page * 10 + i * rows + j + 1
              if (keyword === null) {
                return (
                  <View style={styles.item} key={rank}>
                    <View style={[styles.placeholder, { width: widths[rank - 1], backgroundColor: theme['c-100'] }]} />
                  </View>
                )
              }
              return (
                <Button style={styles.item} onPress={() => { onSearch(keyword) }} key={rank}>
                  <Text style={styles.rank} color={rank <= 3 ? theme['c-primary'] : theme['c-font-label']} size={14}>{rank}</Text>
                  <Text style={styles.keyword} numberOfLines={1}>{keyword}</Text>
                </Button>
              )
            })}
          </View>
        ))}
      </View>
    </View>
  )
}

const styles = createStyle({
  heading: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 17,
    marginBottom: 6,
    minHeight: 44,
  },
  title: {
    fontWeight: 'bold',
  },
  more: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingLeft: 10,
    paddingVertical: 10,
  },
  list: {
    flexDirection: 'row',
    columnGap: 16,
  },
  column: {
    flex: 1,
  },
  item: {
    minHeight: 41,
    flexDirection: 'row',
    alignItems: 'center',
  },
  placeholder: { height: 10, borderRadius: 5 },
  rank: {
    width: 24,
    fontWeight: '600',
  },
  keyword: {
    flex: 1,
  },
})
