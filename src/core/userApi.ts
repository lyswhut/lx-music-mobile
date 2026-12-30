import settingState from '@/store/setting/state'
import { action, state } from '@/store/userApi'
import { addUserApi, getUserApiScript, parseUserApi, removeUserApi as removeUserApiFromStore, setUserApiAllowShowUpdateAlert as setUserApiAllowShowUpdateAlertFromStore } from '@/utils/data'
import { destroy, loadScript } from '@/utils/nativeModules/userApi'


export const accountSourceId = 'user_api_account'
let accountScript = ''

// Keep the authenticated script out of local imports, backups and sync snapshots.
export const registerAccountSource = (script: string) => {
  const info = parseUserApi(script)
  accountScript = script
  action.addUserApi({ ...info, id: accountSourceId, allowShowUpdateAlert: false })
}

export const setUserApi = async(target: LX.UserApi.UserApiInfo) => {
  setUserApiStatus(false, 'initing')
  const script = target.id == accountSourceId ? accountScript : await getUserApiScript(target.id)
  if (target.id !== settingState.setting['common.apiSource']) return
  if (!script) throw new Error('Missing user API script')
  loadScript({ ...target, script })
}

export const destroyUserApi = () => {
  destroy()
}


export const setUserApiStatus: typeof action['setStatus'] = (status, message) => {
  action.setStatus(status, message)
}

export const setUserApiList: typeof action['setUserApiList'] = (list) => {
  action.setUserApiList(list)
}

export const importUserApi = async(script: string) => {
  const info = await addUserApi(script)
  action.addUserApi(info)
}

export const removeUserApi = async(ids: string[]) => {
  const list = await removeUserApiFromStore(ids)
  const account = state.list.find(api => api.id == accountSourceId)
  if (account) list.push(account)
  action.setUserApiList(list)
}

export const setUserApiAllowShowUpdateAlert = async(id: string, enable: boolean) => {
  await setUserApiAllowShowUpdateAlertFromStore(id, enable)
  action.setUserApiAllowShowUpdateAlert(id, enable)
}
