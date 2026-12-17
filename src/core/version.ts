import { compareVer } from '@/utils'
import { downloadNewVersion, getVersionInfo, updateApp } from '@/utils/version'
import versionActions from '@/store/version/action'
import versionState, { type InitState, type VersionInfo } from '@/store/version/state'
import { getIgnoreVersion, getIgnoreVersionFailTipTime, saveIgnoreVersion, saveIgnoreVersionFailTipTime } from '@/utils/data'
import { showVersionModal } from '@/navigation'
import { Platform } from 'react-native'
import { Navigation } from 'react-native-navigation'
import { openUrl, toast } from '@/utils/tools'
import { homepage } from '../../package.json'

export const showModal = () => {
  if (versionState.showModal) return
  versionActions.setVisibleModal(true)
  showVersionModal()
}

export const hideModal = (componentId: string) => {
  if (!versionState.showModal) return
  versionActions.setVisibleModal(false)
  void Navigation.dismissOverlay(componentId)
}

export const checkUpdate = async() => {
  versionActions.setVersionInfo({ status: 'checking', isUnknown: false, isLatest: false })
  let release: VersionInfo
  try {
    release = await getVersionInfo()
  } catch {
    versionActions.setVersionInfo({ newVersion: null, isUnknown: true, status: 'error' })
    if (versionState.showModal) return
    const time = await getIgnoreVersionFailTipTime()
    if (Date.now() - time < 7 * 86400000) return
    saveIgnoreVersionFailTipTime(Date.now())
    toast(global.i18n.t('version_tip_unknown'))
    return
  }

  const isLatest = compareVer(versionState.versionInfo.version, release.version) >= 0
  const ignored = await getIgnoreVersion()
  versionActions.setIgnoreVersion(ignored)
  versionActions.setVersionInfo({ newVersion: release, isLatest, status: 'idle' })
  if (!isLatest && release.version != ignored) showModal()
}

export const installUpdate = () => {
  void updateApp().catch(() => {
    versionActions.setVersionInfo({ status: 'error' })
  })
}

export const downloadUpdate = () => {
  if (Platform.OS == 'ios') {
    void openUrl(`${homepage}/releases`)
    return
  }

  if (versionState.versionInfo.status == 'downloading') return
  versionActions.setVersionInfo({ status: 'downloading' })
  versionActions.setProgress({ total: 0, current: 0 })

  downloadNewVersion(versionState.versionInfo.newVersion!, (total: number, current: number) => {
    versionActions.setProgress({ total, current })
  }).then(() => {
    versionActions.setVersionInfo({ status: 'downloaded' })
    installUpdate()
  }).catch(() => {
    versionActions.setVersionInfo({ status: 'error' })
  })
}


export const setIgnoreVersion = (version: InitState['ignoreVersion']) => {
  versionActions.setIgnoreVersion(version)
  saveIgnoreVersion(version)
}
