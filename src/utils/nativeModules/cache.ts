import { NativeModules } from 'react-native'

const { CacheModule } = NativeModules

export const getAppCacheSize = async(): Promise<number> => CacheModule ? Math.trunc(await CacheModule.getAppCacheSize() as number) : 0
export const clearAppCache = async(): Promise<void> => CacheModule?.clearAppCache()
