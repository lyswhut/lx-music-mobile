import { useContext } from 'react'
import { useSettingValue } from '@/store/setting/hook'
import { ThemeContext } from './state'

export const useTheme = () => useContext(ThemeContext)
export const useTextShadow = () => useSettingValue('theme.fontShadow')
