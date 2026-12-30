import { Platform, StatusBar } from 'react-native'
import { type NAV_ID_Type, type COMPONENT_IDS } from '@/config/constant'
import { getSafeAreaInsetsSync } from '@/utils/nativeModules/utils'


export interface InitState {
  fontSize: number
  statusbarHeight: number
  componentIds: Partial<Record<COMPONENT_IDS, string>>
  navActiveId: NAV_ID_Type
  lastNavActiveId: NAV_ID_Type
  sourceNames: Record<LX.OnlineSource | 'all', string>
  bgPic: string | null
}

const initData = {}

const state: InitState = {
  fontSize: global.lx.fontSize,
  statusbarHeight: Platform.OS == 'ios' ? getSafeAreaInsetsSync().top : StatusBar.currentHeight ?? 0,
  componentIds: {},
  navActiveId: 'nav_today',
  lastNavActiveId: 'nav_today',
  sourceNames: initData as InitState['sourceNames'],
  bgPic: null,
}


export default state
