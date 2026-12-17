import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react'
import { TouchableOpacity, View } from 'react-native'
import { type InitState } from '@/store/hotSearch/state'
import Button from '@/components/common/Button'
import Text from '@/components/common/Text'
import { haptic } from '@/utils/haptics'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { clearHistoryList, getSearchHistory, removeHistoryWord } from '@/core/search/search'
import { Icon } from '@/components/common/Icon'


export type List = NonNullable<InitState['sourceList'][keyof InitState['sourceList']]>

const ListItem = ({ keyword, onSearch, onRemove }: {
  keyword: string
  onSearch: (keyword: string) => void
  onRemove: () => void
}) => {
  const theme = useTheme()
  const t = useI18n()
  return (
    <View style={[styles.chip, { backgroundColor: theme['c-050'] }]}>
      <Button
        style={styles.button}
        onPress={() => { onSearch(keyword) }}
        onLongPress={() => {
          haptic.longPress()
          onRemove()
        }}
      >
        <Text size={13} numberOfLines={1}>{keyword}</Text>
      </Button>
      <Button style={styles.remove} accessibilityRole="button" accessibilityLabel={`${t('delete')} ${keyword}`} onPress={onRemove}>
        <Icon name="close" color={theme['c-600']} size={12} />
      </Button>
    </View>
  )
}


interface HistorySearchProps {
  onSearch: (keyword: string) => void
}
export interface HistorySearchType {
  show: () => void
}

export default forwardRef<HistorySearchType, HistorySearchProps>((props, ref) => {
  const [list, setList] = useState<List>([])
  const isUnmountedRef = useRef(false)
  const t = useI18n()
  const theme = useTheme()

  useEffect(() => {
    isUnmountedRef.current = false
    return () => {
      isUnmountedRef.current = true
    }
  }, [])

  useImperativeHandle(ref, () => ({
    show() {
      void getSearchHistory().then((list) => {
        if (isUnmountedRef.current) return
        setList([...list])
      })
    },
  }), [])

  const handleClear = () => {
    clearHistoryList()
    setList([])
  }

  const handleRemove = (index: number) => {
    removeHistoryWord(index)
    setList(list.filter((_, i) => i != index))
  }

  return (
    list.length
      ? (
          <View>
            <View style={styles.titleContent}>
              <Text size={20} style={styles.title}>{t('search_history_search')}</Text>
              <TouchableOpacity onPress={handleClear} style={styles.titleBtn}>
                <Icon name="eraser" color={theme['c-600']} size={17} />
              </TouchableOpacity>
            </View>
            <View style={styles.list}>
              {
                list.map((keyword, index) => (
                  <ListItem keyword={keyword} key={keyword} onSearch={props.onSearch} onRemove={() => { handleRemove(index) }} />
                ))
              }
            </View>
          </View>
        )
      : null
  )
})


const styles = createStyle({
  titleContent: {
    paddingTop: 13,
    justifyContent: 'space-between',
    flexDirection: 'row',
    alignItems: 'center',
  },
  title: {
    fontWeight: 'bold',
  },
  titleBtn: {
    marginLeft: 10,
    padding: 10,
  },
  list: {
    // paddingLeft: 15,
    // paddingRight: 15,
    flexDirection: 'row',
    flexWrap: 'wrap',
    // paddingBottom: 15,
  },
  chip: {
    maxWidth: '100%',
    flexDirection: 'row',
    overflow: 'hidden',
    minHeight: 36,
    borderRadius: 22,
    marginRight: 8,
    marginTop: 9,
  },
  button: {
    flexShrink: 1,
    paddingLeft: 14,
    justifyContent: 'center',
  },
  remove: {
    width: 32,
    justifyContent: 'center',
    alignItems: 'center',
  },
})
