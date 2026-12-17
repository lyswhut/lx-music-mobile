import { ScrollView, StyleSheet } from 'react-native'
import { useI18n } from '@/lang'
import TagGroup, { type TagGroupProps } from './TagGroup'

// 第一个名称是映射到各平台标签表的统一名称，切换语言不影响已选分类。
export type Tag = [string, string, string]
const categories: Array<{ id: 'language' | 'genre' | 'scene' | 'mood' | 'theme', tags: Tag[] }> = [
  {
    id: 'language',
    tags: [
      ['华语', '華語', 'Mandarin'], ['粤语', '粵語', 'Cantonese'], ['欧美', '歐美', 'Western'],
      ['日语', '日語', 'Japanese'], ['韩语', '韓語', 'Korean'], ['小语种', '其他語言', 'More languages'],
    ],
  },
  {
    id: 'genre',
    tags: [
      ['流行', '流行', 'Pop'], ['摇滚', '搖滾', 'Rock'], ['民谣', '民謠', 'Folk'], ['古风', '古風', 'Chinese folk'],
      ['电子', '電子', 'Electronic'], ['说唱', '說唱', 'Hip-Hop'], ['爵士', '爵士', 'Jazz'], ['R&B', 'R&B', 'R&B'],
      ['古典', '古典', 'Classical'], ['轻音乐', '輕音樂', 'Easy listening'],
    ],
  },
  {
    id: 'scene',
    tags: [
      ['清晨', '清晨', 'Morning'], ['夜晚', '夜晚', 'Night'], ['学习', '學習', 'Study'], ['工作', '工作', 'Work'],
      ['运动', '運動', 'Workout'], ['驾车', '駕車', 'Driving'], ['旅行', '旅行', 'Travel'], ['散步', '散步', 'Walking'],
    ],
  },
  {
    id: 'mood',
    tags: [
      ['治愈', '治癒', 'Healing'], ['快乐', '快樂', 'Happy'], ['浪漫', '浪漫', 'Romantic'], ['放松', '放鬆', 'Relax'],
      ['怀旧', '懷舊', 'Nostalgic'], ['伤感', '傷感', 'Sad'], ['安静', '安靜', 'Calm'], ['孤独', '孤獨', 'Lonely'],
    ],
  },
  {
    id: 'theme',
    tags: [
      ['影视原声', '影視原聲', 'Soundtracks'], ['ACG', 'ACG', 'Anime'], ['游戏', '遊戲', 'Gaming'], ['校园', '校園', 'Campus'],
      ['经典', '經典', 'Classics'], ['翻唱', '翻唱', 'Covers'], ['钢琴', '鋼琴', 'Piano'], ['吉他', '吉他', 'Guitar'],
    ],
  },
]

const tags = new Map(categories.flatMap(group => group.tags).map(tag => [tag[0], tag]))
export const findTag = (name: string) => tags.get(name)

export type ListProps = Pick<TagGroupProps, 'activeTag' | 'onTagChange'>

export default (props: ListProps) => {
  const t = useI18n()
  return (
    <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
      {categories.map(group => (
        <TagGroup key={group.id} name={t(`songlist_cat_${group.id}`)} tags={group.tags} {...props} />
      ))}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 4, paddingBottom: 28, gap: 22 },
})
