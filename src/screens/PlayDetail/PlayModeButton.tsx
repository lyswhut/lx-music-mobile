import { type ComponentType } from 'react'
import { View } from 'react-native'
import Text from '@/components/common/Text'
import { toast } from '@/utils/tools'
import { MUSIC_TOGGLE_MODE_LIST } from '@/config/constant'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import { updateSetting } from '@/core/common'

const modes = {
  listLoop: ['list-loop', 'play_list_loop'],
  random: ['list-random', 'play_list_random'],
  shuffle: ['list-random', 'play_list_shuffle'],
  list: ['list-order', 'play_list_order'],
  singleLoop: ['single-loop', 'play_single_loop'],
  none: ['single', 'play_single'],
} as const

export default ({ Btn }: { Btn: ComponentType<{ icon: string, color?: string, onPress: () => void }> }) => {
  const mode = useSettingValue('player.togglePlayMethod')
  const theme = useTheme()
  const t = useI18n()
  const toggle = () => {
    const next = MUSIC_TOGGLE_MODE_LIST[(MUSIC_TOGGLE_MODE_LIST.indexOf(mode) + 1) % MUSIC_TOGGLE_MODE_LIST.length]
    updateSetting({ 'player.togglePlayMethod': next })
    toast(t(modes[next][1]))
  }

  if (mode != 'shuffle') return <Btn icon={(modes[mode] ?? modes.none)[0]} onPress={toggle} />
  return (
    <View>
      <Btn icon={modes.shuffle[0]} color={theme['c-primary-font']} onPress={toggle} />
      <View pointerEvents="none" style={{ position: 'absolute', bottom: 0, right: 0 }}>
        <Text size={11} color={theme['c-primary-font']}>✓</Text>
      </View>
    </View>
  )
}
