import { useCallback, useMemo, memo } from 'react'
import { Platform, View, ScrollView } from 'react-native'

import { compareVer, sizeFormate } from '@/utils'

import Button from '@/components/common/Button'
import { getContrastTextColor } from '@/components/common/Glass'
import { createStyle } from '@/utils/tools'
import { useBackHandler } from '@/utils/hooks/useBackHandler'
import { useTheme } from '@/store/theme/hook'
import { type VersionInfo } from '@/store/version/state'
import Text from '@/components/common/Text'
import { useI18n } from '@/lang'
import { useVersionDownloadProgressUpdated, useVersionInfo, useVersionInfoIgnoreVersionUpdated } from '@/store/version/hook'
import ModalContent from './ModalContent'
import { checkUpdate, downloadUpdate, hideModal, installUpdate, setIgnoreVersion } from '@/core/version'

const VersionItem = ({ version, desc }: VersionInfo) => {
  return (
    <View style={styles.versionItem}>
      <Text style={styles.label}>v{version}</Text>
      <Text selectable style={styles.desc}>{desc}</Text>
    </View>
  )
}

const Content = memo(({ title, newVersionInfo }: {
  title: string
  newVersionInfo: VersionInfo | null
}) => {
  const t = useI18n()

  const history = useMemo(() => {
    if (!newVersionInfo?.history) return []
    let arr = []
    for (const ver of newVersionInfo?.history) {
      if (compareVer(currentVer, ver.version) < 0) arr.push(ver)
    }
    return arr
  }, [newVersionInfo])

  return (
    <View style={styles.main}>
      <Text style={styles.title}>{title}</Text>
      <ScrollView style={styles.content} keyboardShouldPersistTaps={'always'}>
        {newVersionInfo && <Text style={styles.label}>{t('version_label_latest_ver')}{newVersionInfo.version}</Text>}
        <Text style={styles.label}>{t('version_label_current_ver')}{currentVer}</Text>
        {
          newVersionInfo?.desc
            ? (
                <View>
                  <Text style={styles.label}>{t('version_label_change_log')}</Text>
                  <View style={{ paddingLeft: 10, marginTop: 5 }}>
                    <Text selectable style={styles.desc}>{newVersionInfo.desc}</Text>
                  </View>
                </View>
              )
            : null
        }
        {
          history.length
            ? (
                <View style={styles.history}>
                  <Text style={styles.label}>{t('version_label_history')}</Text>
                  <View style={{ paddingLeft: 10, marginTop: 5 }}>
                    {history.map((item, index) => <VersionItem key={index} version={item.version} desc={item.desc} />)}
                  </View>
                </View>
              )
            : null
        }
      </ScrollView>
    </View>
  )
})

const currentVer = process.versions.app
const VersionModal = ({ componentId }: { componentId: string }) => {
  const theme = useTheme()
  const t = useI18n()
  const { status, isUnknown, isLatest, newVersion } = useVersionInfo()
  const progress = useVersionDownloadProgressUpdated()
  const ignoreVersion = useVersionInfoIgnoreVersionUpdated()
  useBackHandler(useCallback(() => {
    hideModal(componentId)
    return true
  }, [componentId]))

  const checking = status == 'checking'
  const available = checking || isUnknown ? null : newVersion
  const canIgnore = available && !isLatest && (status == 'idle' || status == 'error')
  const isAndroid = Platform.OS == 'android'
  const accent = isAndroid ? theme['c-primary'] : theme['c-button-background']
  const secondary = { ...styles.btn, backgroundColor: theme['c-button-background'] }
  let title: string
  let tip = ''
  let confirm: { text: string, action: () => void } | undefined

  if (checking) {
    title = t('version_title_checking')
  } else if (isUnknown) {
    title = t('version_title_unknown')
    tip = t('version_tip_unknown')
    confirm = { text: t('version_btn_failed'), action: () => { void checkUpdate() } }
  } else if (isLatest) {
    title = t('version_title_latest')
  } else if (status == 'downloading') {
    title = t('version_title_new')
    tip = t('version_btn_downloading', {
      total: sizeFormate(progress.total),
      current: sizeFormate(progress.current),
      progress: progress.total ? (progress.current / progress.total * 100).toFixed(2) : '0',
    })
  } else if (status == 'downloaded') {
    title = t('version_title_update')
    tip = t('version_tip_downloaded')
    confirm = { text: t('version_btn_update'), action: installUpdate }
  } else if (status == 'error') {
    title = t('version_title_failed')
    tip = t('version_tip_failed')
    confirm = { text: t('version_btn_failed'), action: downloadUpdate }
  } else {
    title = t('version_title_new')
    confirm = { text: t(isAndroid ? 'version_btn_download' : 'version_btn_new'), action: downloadUpdate }
  }

  return (
    <ModalContent>
      <Content title={title} newVersionInfo={available} />
      {!!tip && <Text style={styles.tip} color={theme['c-primary-font']}>{tip}</Text>}
      <View style={styles.btns}>
        {canIgnore && (
          <Button accessibilityRole="button" style={secondary} onPress={() => {
            setIgnoreVersion(ignoreVersion == available.version ? null : available.version)
          }}>
            <Text style={styles.action} color={theme['c-button-font']}>{t(ignoreVersion == available.version ? 'version_btn_ignore_cancel' : 'version_btn_ignore')}</Text>
          </Button>
        )}
        <Button accessibilityRole="button" style={secondary} onPress={() => { hideModal(componentId) }}>
          <Text style={styles.action} color={theme['c-button-font']}>{t(status == 'downloading' ? 'version_btn_min' : 'version_btn_close')}</Text>
        </Button>
        {confirm && (
          <Button accessibilityRole="button" style={{ ...styles.btn, backgroundColor: accent }} onPress={confirm.action}>
            <Text style={styles.action} color={isAndroid ? getContrastTextColor(accent) : theme['c-button-font']}>{confirm.text}</Text>
          </Button>
        )}
      </View>
    </ModalContent>
  )
}

const styles = createStyle({
  main: {
    // flexGrow: 0,
    flexShrink: 1,
    marginTop: 15,
    marginLeft: 15,
    marginRight: 15,
    marginBottom: 20,
  },
  content: {
    flexGrow: 0,
  },
  title: {
    fontSize: 18,
    textAlign: 'center',
    marginBottom: 15,
  },
  history: {
    marginTop: 15,
  },
  versionItem: {
    marginBottom: 10,
  },
  label: {
    fontSize: 14,
    marginBottom: 2,
  },
  desc: {
    fontSize: 13,
    lineHeight: 18,
  },
  tip: {
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 10,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 15,
    paddingLeft: 15,
    flexWrap: 'wrap',
    rowGap: 8,
  },
  btn: {
    flex: 1,
    minHeight: 44,
    minWidth: 76,
    justifyContent: 'center',
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 10,
    alignItems: 'center',
    borderRadius: 4,
    marginRight: 15,
  },
  action: { textAlign: 'center' },
})

export default VersionModal

