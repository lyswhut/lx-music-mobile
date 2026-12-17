import settingState from '@/store/setting/state'
import { state as userApiState } from '@/store/userApi'
import { updateSetting } from './common'
import { destroyUserApi, setUserApi, setUserApiStatus } from './userApi'


export const setApiSource = (id: string) => {
  const init = global.lx.apiInitPromise
  if (init[1]) {
    init[0] = new Promise(resolve => {
      init[1] = false
      init[2] = (result: boolean) => {
        init[1] = true
        resolve(result)
      }
    })
  }

  global.lx.qualityList = {}
  global.lx.apis = {}
  const target = userApiState.list.find(api => api.id === id)
  const currentId = settingState.setting['common.apiSource']
  if (!id || !target || id.startsWith('user_api_builtin')) {
    if (currentId !== '') updateSetting({ 'common.apiSource': '' })
    destroyUserApi()
    setUserApiStatus(false, '')
    init[2](false)
    global.state_event.apiSourceUpdated('')
    return
  }

  if (id !== currentId) {
    updateSetting({ 'common.apiSource': id })
    global.state_event.apiSourceUpdated(id)
  }
  setUserApi(target).catch((err: Error) => {
    if (id !== settingState.setting['common.apiSource']) return
    setUserApiStatus(false, err.message)
    init[2](false)
    console.error(err)
  })
}
