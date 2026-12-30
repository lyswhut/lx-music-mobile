import storage from '@react-native-async-storage/async-storage'

export interface Session {
  token: string
  expiresAt: number
  user: { id: number, username: string, isAdmin: boolean }
}

interface Profile {
  owner: number
  session: Session | null
  returnToSync: boolean
  agreed: boolean
}

const reserved = '@yuntone/'
const profileKey = reserved + 'profile'
let profile: Profile | null = null
let prefix = ''

// The first account owns the unprefixed, pre-login data. Keep the namespace
// fixed until the JS runtime reloads so outstanding writes stay with their owner.
const storageReady = storage.getItem(profileKey).then(async raw => {
  if (!raw) return
  const saved: Profile = JSON.parse(raw)
  if (!Number.isSafeInteger(saved.owner) || saved.owner <= 0) throw new Error('本机账号索引无效')
  if (saved.session && !(saved.session.expiresAt > Date.now() && Number.isSafeInteger(saved.session.user.id))) {
    saved.session = null
    saved.returnToSync = true
  }
  profile = saved
  if (saved.session?.user.id !== saved.owner) prefix = reserved + (saved.session?.user.id ?? 'guest') + '/'
  if (saved.returnToSync) await storage.setItem(profileKey, JSON.stringify({ ...saved, returnToSync: false }))
})

export const currentSession = () => profile?.session ?? null
export const returningToSync = () => profile?.returnToSync === true
export const hasAgreedOnDevice = () => profile?.agreed === true
export const switchSession = async(session: Session | null, agreed: boolean) => {
  const owner = profile ? profile.owner : session!.user.id
  await storage.setItem(profileKey, JSON.stringify({ owner, session, agreed, returnToSync: true }))
}

const scoped = (key: string) => prefix + key
const getAllKeys = async() => {
  await storageReady
  return (await storage.getAllKeys())
    .filter(key => prefix ? key.startsWith(prefix) : !key.startsWith(reserved))
    .map(key => key.slice(prefix.length))
}

export default {
  getAllKeys,
  async getItem(key: string) {
    await storageReady
    return storage.getItem(scoped(key))
  },
  async setItem(key: string, value: string) {
    await storageReady
    return storage.setItem(scoped(key), value)
  },
  async removeItem(key: string) {
    await storageReady
    return storage.removeItem(scoped(key))
  },
  async multiGet(keys: readonly string[]) {
    await storageReady
    const pairs = await storage.multiGet(keys.map(scoped))
    return pairs.map(([key, value]): [string, string | null] => [key.slice(prefix.length), value])
  },
  async multiSet(entries: ReadonlyArray<readonly [string, string]>) {
    await storageReady
    return storage.multiSet(entries.map(([key, value]) => [scoped(key), value]))
  },
  async multiRemove(keys: readonly string[]) {
    await storageReady
    return storage.multiRemove(keys.map(scoped))
  },
  async clear() {
    await storage.multiRemove((await getAllKeys()).map(scoped))
  },
}
