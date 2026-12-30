import { AppState, Dimensions, NativeEventEmitter, NativeModules, Platform, Share } from 'react-native'
import { coverUrl } from '@/utils/cover'

const { UtilsModule } = NativeModules

export interface SafeAreaInsets {
  top: number
  bottom: number
  left: number
  right: number
}

export const getSafeAreaInsetsSync = (): SafeAreaInsets => {
  if (Platform.OS != 'ios' || !UtilsModule) return { top: 0, bottom: 0, left: 0, right: 0 }
  const constants = UtilsModule.getConstants?.()
  return {
    top: constants?.safeAreaTop ?? UtilsModule.safeAreaTop ?? 0,
    bottom: constants?.safeAreaBottom ?? UtilsModule.safeAreaBottom ?? 0,
    left: constants?.safeAreaLeft ?? UtilsModule.safeAreaLeft ?? 0,
    right: constants?.safeAreaRight ?? UtilsModule.safeAreaRight ?? 0,
  }
}

export const getSafeAreaInsets = async(): Promise<SafeAreaInsets> => {
  if (typeof UtilsModule?.getSafeAreaInsets === 'function') return UtilsModule.getSafeAreaInsets()
  return getSafeAreaInsetsSync()
}

export const showNativeToast = (message: string, duration: 'long' | 'short' = 'short', position: 'top' | 'center' | 'bottom' = 'bottom'): boolean => {
  if (typeof UtilsModule?.showToast !== 'function') return false
  UtilsModule.showToast(message, duration, position)
  return true
}

export const pickPlaylistCover = async(): Promise<string | null> => UtilsModule?.pickPlaylistCover?.() ?? null
export const extractArtworkAccent = async(url: string): Promise<string | null> => {
  if (typeof UtilsModule?.extractArtworkAccent !== 'function') return null
  return UtilsModule.extractArtworkAccent(coverUrl(url, 220)) as Promise<string | null>
}
export const publishMusic = async(tmp: string, title: string, artist: string, album: string, seconds: number): Promise<string> => {
  if (typeof UtilsModule?.publishMusic !== 'function') throw new Error('Unsupported on this platform')
  return UtilsModule.publishMusic(tmp, title, artist, album, seconds)
}
export const localMusicTags = async(path: string): Promise<{ composer: string | null, genre: string | null }> => {
  return UtilsModule?.localMusicTags?.(path) ?? { composer: null, genre: null }
}
export const savedMusicFormat = async(uri: string): Promise<string | null> => {
  if (typeof UtilsModule?.savedMusicFormat !== 'function') throw new Error('Unsupported on this platform')
  return UtilsModule.savedMusicFormat(uri)
}
export const isNetworkConnected = async(): Promise<boolean> => {
  if (typeof UtilsModule?.isNetworkConnected === 'function') return UtilsModule.isNetworkConnected()
  return (await getNetworkState()).connected
}
export const getNetworkState = async(): Promise<{ connected: boolean, isWifi: boolean }> => {
  if (typeof UtilsModule?.getNetworkState === 'function') {
    return UtilsModule.getNetworkState() as Promise<{ connected: boolean, isWifi: boolean }>
  }
  if (typeof UtilsModule?.isNetworkConnected !== 'function') return { connected: true, isWifi: false }
  const connected = await UtilsModule.isNetworkConnected() as boolean
  return { connected, isWifi: Platform.OS == 'android' && connected }
}
export const captureViewPoster = async(viewTag: number, title: string, share = false): Promise<string | null> => {
  if (typeof UtilsModule?.captureViewPoster !== 'function') return null
  return UtilsModule.captureViewPoster(viewTag, title, share) as Promise<string | null>
}
export const performHaptic = (type: 'tick' | 'impact' | 'confirm' | 'longPress' = 'impact') => {
  UtilsModule?.performHaptic?.(type)
}

export const exitApp = () => { UtilsModule?.exitApp?.() }
export const reloadAccount = () => { UtilsModule.reloadAccount() }

export const getSupportedAbis = async(): Promise<string[]> => UtilsModule?.getSupportedAbis?.() ?? []

export const installApk = (filePath: string, fileProviderAuthority: string) => {
  if (Platform.OS == 'ios' || typeof UtilsModule?.installApk !== 'function') return Promise.reject(new Error('Unsupported on this platform'))
  return UtilsModule.installApk(filePath, fileProviderAuthority)
}


export const screenkeepAwake = () => {
  if (!UtilsModule?.screenkeepAwake || global.lx.isScreenKeepAwake) return
  global.lx.isScreenKeepAwake = true
  UtilsModule.screenkeepAwake()
}
export const screenUnkeepAwake = () => {
  // console.log('screenUnkeepAwake')
  if (!UtilsModule?.screenUnkeepAwake || !global.lx.isScreenKeepAwake) return
  global.lx.isScreenKeepAwake = false
  UtilsModule.screenUnkeepAwake()
}

export const getWIFIIPV4Address = async(): Promise<string> => UtilsModule?.getWIFIIPV4Address?.() ?? ''

export const getDeviceName = async(): Promise<string> => {
  return (await UtilsModule?.getDeviceName?.()) || 'Unknown'
}

export const isNotificationsEnabled = async(): Promise<boolean | undefined> => UtilsModule?.isNotificationsEnabled?.()

export const requestNotificationPermission = async() => new Promise<boolean | undefined>((resolve) => {
  if (!UtilsModule?.openNotificationPermissionActivity) {
    resolve(false)
    return
  }
  let subscription = AppState.addEventListener('change', (state) => {
    if (state != 'active') return
    subscription.remove()
    setTimeout(() => {
      void isNotificationsEnabled().then(resolve, () => { resolve(undefined) })
    }, 1000)
  })
  const openFailed = () => {
    subscription.remove()
    resolve(false)
  }
  UtilsModule.openNotificationPermissionActivity().then((result: boolean) => {
    if (!result) openFailed()
  }, openFailed)
})

export const shareText = async(shareTitle: string, title: string, text: string): Promise<void> => {
  if (UtilsModule?.shareText) return UtilsModule.shareText(shareTitle, title, text)
  await Share.share({ title, message: text }, { dialogTitle: shareTitle })
}

export const getSystemLocales = async(): Promise<string> => {
  if (UtilsModule?.getSystemLocales) return UtilsModule.getSystemLocales()
  const settings = NativeModules.SettingsManager?.settings
  const locale = settings?.AppleLocale ?? settings?.AppleLanguages?.[0] ?? ''
  return locale.replace('-', '_').toLowerCase()
}

export const onScreenStateChange = (handler: (state: 'ON' | 'OFF') => void): () => void => {
  if (!UtilsModule) return () => undefined
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UtilsModule)
  const eventListener = eventEmitter.addListener('screen-state', event => {
    handler(event.state as 'ON' | 'OFF')
  })

  return () => {
    eventListener.remove()
  }
}

export const getWindowSize = async(): Promise<{ width: number, height: number }> => {
  if (UtilsModule?.getWindowSize) return UtilsModule.getWindowSize()
  const { width, height, scale } = Dimensions.get('window')
  return { width: width * scale, height: height * scale }
}

export const onWindowSizeChange = (handler: (size: { width: number, height: number }) => void): () => void => {
  if (!UtilsModule) return () => undefined
  UtilsModule.listenWindowSizeChanged?.()
  // eslint-disable-next-line @typescript-eslint/no-unsafe-argument
  const eventEmitter = new NativeEventEmitter(UtilsModule)
  const eventListener = eventEmitter.addListener('screen-size-changed', event => {
    handler(event as { width: number, height: number })
  })

  return () => {
    eventListener.remove()
  }
}

export const isIgnoringBatteryOptimization = async(): Promise<boolean> => {
  return UtilsModule?.isIgnoringBatteryOptimization?.() ?? true
}

export const requestIgnoreBatteryOptimization = async() => new Promise<boolean>((resolve) => {
  if (!UtilsModule?.requestIgnoreBatteryOptimization) {
    resolve(false)
    return
  }
  let subscription = AppState.addEventListener('change', (state) => {
    if (state != 'active') return
    subscription.remove()
    setTimeout(() => {
      void isIgnoringBatteryOptimization().then(resolve)
    }, 1000)
  })
  UtilsModule.requestIgnoreBatteryOptimization().then((result: boolean) => {
    if (result) return
    subscription.remove()
    resolve(false)
  })
})
