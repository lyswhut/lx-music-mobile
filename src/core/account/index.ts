import { useSyncExternalStore } from 'react'
import { AppState } from 'react-native'
import { currentSession, returningToSync, switchSession, type Session } from '@/plugins/accountStorage'
import { getData, saveData } from '@/plugins/storage'
import { destroy as destroyPlayer } from '@/plugins/player/utils'
import { reloadAccount } from '@/utils/nativeModules/utils'
import { syncAutoCatalog } from '@/utils/nativeModules/systemEntry'
import { setNavActiveId } from '@/core/common'
import { setApiSource } from '@/core/apiSource'
import { accountSourceId, destroyUserApi, registerAccountSource } from '@/core/userApi'
import settingState from '@/store/setting/state'
import { state as userApiState } from '@/store/userApi'
import { ApiError, request } from './api'
import { synchronize } from './sync'

type User = Session['user']
export type AccountUser = User & { enabled: boolean }
interface Account {
  user: User | null
  enabled: boolean
  busy: boolean
  message: string
  sourceError: string
  lastSync: number | null
}

const enabledKey = 'account.sync.enabled'
const lastSyncKey = 'account.sync.time'
let state: Account = { user: null, enabled: false, busy: false, message: '', sourceError: '', lastSync: null }
const listeners = new Set<() => void>()
const subscribe = (notify: () => void) => {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
const publish = (patch: Partial<Account>) => {
  state = { ...state, ...patch }
  listeners.forEach(notify => { notify() })
}
export const useAccount = () => useSyncExternalStore(subscribe, () => state)

let switching = false
let refreshing = false
let scheduled: ReturnType<typeof setTimeout>

const endSwitch = () => {
  switching = false
  publish({ busy: false })
}

const changeAccount = async(session: Session | null) => {
  if (switching) return
  switching = true
  publish({ busy: true })
  clearTimeout(scheduled)
  try {
    await switchSession(session, settingState.setting['common.isAgreePact'])
  } catch (error) {
    endSwitch()
    throw error
  }
  destroyUserApi()
  syncAutoCatalog('{}')
  await destroyPlayer().finally(reloadAccount)
}

export const login = async(username: string, password: string) => {
  publish({ busy: true, message: '' })
  try {
    const session = await request<Session>('/login', 'POST', { username, password })
    if (!session.token || !Number.isSafeInteger(session.user?.id) || !(session.expiresAt > Date.now())) {
      throw new Error('登录凭证无效')
    }
    await changeAccount(session)
  } finally {
    if (!switching) publish({ busy: false })
  }
}

export const logout = async() => {
  publish({ busy: true })
  try {
    await request('/logout', 'POST')
  } finally {
    // Offline logout must remove access to the source and the private library too.
    await changeAccount(null)
  }
}

const authorized = async<T>(operation: () => Promise<T>) => {
  try {
    return await operation()
  } catch (error) {
    if (error instanceof ApiError && error.status == 401) await changeAccount(null)
    throw error
  }
}

export const listUsers = async() => (await authorized(async() => request<{ users: AccountUser[] }>('/users'))).users
export const createUser = async(username: string, password: string) =>
  authorized(async() => request('/users', 'POST', { username, password }))
export const updateUser = async(id: number, changes: { username?: string, password?: string, enabled?: boolean }) =>
  authorized(async() => request('/users/' + id, 'PATCH', changes))
export const deleteUser = async(id: number) => authorized(async() => request('/users/' + id, 'DELETE'))

export const syncNow = async() => {
  if (!state.enabled || state.busy || switching) return
  clearTimeout(scheduled)
  publish({ busy: true })
  try {
    await authorized(synchronize)
    const lastSync = Date.now()
    await saveData(lastSyncKey, lastSync)
    publish({ lastSync, message: '' })
  } finally {
    if (!switching) publish({ busy: false })
  }
}

export const setSyncEnabled = async(enabled: boolean) => {
  await saveData(enabledKey, enabled)
  publish({ enabled, message: '' })
  if (enabled) await syncNow()
  else clearTimeout(scheduled)
}

const showError = (error: Error) => { publish({ message: error.message }) }
const schedule = () => {
  if (!state.enabled || switching) return
  clearTimeout(scheduled)
  scheduled = setTimeout(() => { void syncNow().catch(showError) }, 3000)
}

// Source access follows login. Only snapshots depend on the sync switch.
const refreshSource = async() => {
  if (!userApiState.list.some(api => api.id == accountSourceId)) {
    const { script } = await request<{ script: string }>('/source')
    if (switching) return
    registerAccountSource(script)
    if (returningToSync() || !settingState.setting['common.apiSource']) setApiSource(accountSourceId)
    publish({ sourceError: '' })
  } else if (!state.enabled) {
    const { user } = await request<{ user: User }>('/me')
    publish({ user, sourceError: '' })
  }
}

const refresh = () => {
  if (switching || refreshing) return
  if (currentSession()!.expiresAt <= Date.now()) {
    void changeAccount(null).catch(showError)
    return
  }
  refreshing = true
  void authorized(refreshSource).catch((error: Error) => {
    publish({ sourceError: error.message })
  }).finally(() => { refreshing = false })
  if (state.enabled) void syncNow().catch(showError)
}

export const initAccount = async() => {
  if (returningToSync()) {
    global.lx.settingActiveId = 'sync'
    setNavActiveId('nav_setting')
  }
  const session = currentSession()
  if (!session) return
  publish({
    user: session.user,
    enabled: await getData<boolean>(enabledKey) === true,
    lastSync: await getData<number>(lastSyncKey),
  })
  global.state_event.on('configUpdated', schedule)
  global.state_event.on('fontSizeUpdated', schedule)
  global.state_event.on('mylistUpdated', schedule)
  global.app_event.on('myListMusicUpdate', schedule)
  global.app_event.on('playerPlaying', schedule)
  global.app_event.on('pause', schedule)
  global.dislike_event.on('dislike_changed', schedule)
  AppState.addEventListener('change', status => {
    if (status == 'active') refresh()
  })
  setInterval(() => {
    if (AppState.currentState == 'active' || Date.now() >= session.expiresAt) refresh()
  }, 60000)
  refresh()
}
