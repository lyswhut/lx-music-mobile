import Vertical from './Vertical'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useCallback } from 'react'
import commonState from '@/store/common/state'
import { setNavActiveId } from '@/core/common'

export type { SettingScreenIds } from './Main'

export default () => {
  useBackHandler(useCallback(() => {
    if (Object.keys(commonState.componentIds).length == 1 && commonState.navActiveId == 'nav_setting') {
      setNavActiveId('nav_library')
      return true
    }
    return false
  }, []))

  return <Vertical />
}
