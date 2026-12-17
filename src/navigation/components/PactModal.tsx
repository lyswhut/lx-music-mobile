import { useMemo, useState, useEffect } from 'react'
import { View, ScrollView } from 'react-native'
import { Navigation } from 'react-native-navigation'

import Button from '@/components/common/Button'
import { createStyle } from '@/utils/tools'
import { useSettingValue } from '@/store/setting/hook'
import { useTheme } from '@/store/theme/hook'
import Text from '@/components/common/Text'
import ModalContent from './ModalContent'
import { exitApp } from '@/utils/nativeModules/utils'
import { updateSetting } from '@/core/common'
import { checkUpdate } from '@/core/version'
import { initDeeplink } from '@/core/init/deeplink'
import settingState from '@/store/setting/state'

const Content = () => {
  return (
    <View style={styles.main}>
      <Text style={styles.title} size={18} >云商音乐使用与许可协议</Text>
      <ScrollView style={styles.content} keyboardShouldPersistTaps={'always'}>
        {!settingState.setting['common.isAgreePact'] && <Text selectable style={styles.bold} >在使用本软件前，你（使用者）需同意本协议才可继续使用。{'\n'}</Text>}
        <Text selectable style={styles.text} >词语约定：本协议中的“本软件”指「云商音乐」移动版；“使用者”指同意并使用本软件的用户；“第三方音乐平台”指各公开音乐服务平台；“版权数据”指包括但不限于图像、音频、曲目名称等他人享有版权的数据。{'\n'}</Text>
        <Text selectable style={styles.bold} >一、数据来源{'\n'}</Text>
        <Text selectable style={styles.text} >1.1 本软件的公开元数据检索能力来自各平台公开接口，经过筛选与整理后展示，本软件不对第三方数据的准确性作担保。{'\n'}</Text>
        <Text selectable style={styles.text} >1.2 在线播放地址由登录时加载的账号音源或自行导入的音源脚本返回。退出登录会清除账号音源。本软件无法校验返回音频的准确性。{'\n'}</Text>
        <Text selectable style={styles.text} >1.3 首次登录会将本机已有资料归入该账号。开启同步后，设置、歌单、音乐偏好及听歌记录会同步到东京服务器。关闭同步会停止传输，云端已同步的数据仍会保留。{'\n'}</Text>
        <Text selectable style={styles.bold} >二、版权数据{'\n'}</Text>
        <Text selectable style={styles.text} >2.1 使用本软件过程中产生的缓存或版权数据，本软件不享有其所有权。为了避免侵权，请使用者在 <Text style={styles.bold}>24 小时内</Text> 自行清理相关版权缓存数据。{'\n'}</Text>
        <Text selectable style={styles.bold} >三、资源与免责声明{'\n'}</Text>
        <Text selectable style={styles.text} >3.1 本软件仅用于个人学习、技术交流与音乐欣赏体验，不含任何商业广告或付费推广。{'\n'}</Text>
        <Text selectable style={styles.text} >3.2 <Text style={styles.bold}>请勿在违反当地法律法规的情况下使用本软件</Text>。因使用或无法使用本软件所产生的任何直接、间接、偶然或连带责任由使用者自行承担。{'\n'}</Text>
        <Text selectable style={styles.bold} >四、版权保护{'\n'}</Text>
        <Text selectable style={styles.text} >4.1 音乐创作不易，请尊重版权，支持正版。{'\n'}</Text>
        <Text selectable style={styles.bold} >五、接受协议{'\n'}</Text>
        <Text selectable style={styles.text} >5.1 若你继续使用云商音乐，即代表你已阅读并接受本协议。</Text>
      </ScrollView>
    </View>
  )
}

const Footer = ({ componentId }: { componentId: string }) => {
  const theme = useTheme()
  const isAgreePact = useSettingValue('common.isAgreePact')
  const [time, setTime] = useState(5)

  const handleRejct = () => {
    exitApp()
  }

  const handleConfirm = () => {
    let _isAgreePact = isAgreePact
    if (!isAgreePact) updateSetting({ 'common.isAgreePact': true })
    void Navigation.dismissOverlay(componentId)
    if (!_isAgreePact) {
      void checkUpdate()
      void initDeeplink()
    }
  }


  const confirmBtn = useMemo(() => {
    if (isAgreePact) return { disabled: false, text: '关闭' }
    return time ? { disabled: true, text: `接受（${time}）` } : { disabled: false, text: '接受' }
  }, [isAgreePact, time])

  useEffect(() => {
    if (isAgreePact) return
    const timeoutTools = {
      timeout: null as NodeJS.Timeout | null,
      start() {
        this.timeout = setTimeout(() => {
          setTime(time => {
            time--
            if (time > 0) this.start()
            return time
          })
        }, 1000)
      },
      clear() {
        if (!this.timeout) return
        clearTimeout(this.timeout)
      },
    }
    timeoutTools.start()
    return () => {
      timeoutTools.clear()
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  return (
    <>
      {
        isAgreePact
          ? null
          : (
              <Text selectable style={styles.tip} size={13}>若你（使用者）接受以上协议，请点击下面的“接受”按钮签署本协议；若不接受，请点击“不接受”后退出软件并清除本软件的所有数据。</Text>
            )
      }
      <View style={styles.btns}>
        {
          isAgreePact
            ? null
            : (
                <Button style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={handleRejct}>
                  <Text color={theme['c-button-font']}>不接受</Text>
                </Button>
              )
        }
        <Button disabled={confirmBtn.disabled} style={{ ...styles.btn, backgroundColor: theme['c-button-background'] }} onPress={handleConfirm}>
          <Text color={theme['c-button-font']}>{confirmBtn.text}</Text>
        </Button>
      </View>
    </>
  )
}

const PactModal = ({ componentId }: { componentId: string }) => {
  return (
    <ModalContent>
      <Content />
      <Footer componentId={componentId} />
    </ModalContent>
  )
}

const styles = createStyle({
  main: {
    // flexGrow: 0,
    flexShrink: 1,
    marginTop: 15,
    marginBottom: 10,
  },
  content: {
    flexGrow: 0,
    marginLeft: 5,
    marginRight: 5,
    paddingLeft: 10,
    paddingRight: 10,
  },
  title: {
    textAlign: 'center',
    marginBottom: 15,
  },
  part: {
    marginBottom: 10,
  },
  text: {
    fontSize: 14,
    textAlignVertical: 'bottom',
    marginBottom: 5,
  },
  bold: {
    fontSize: 14,
    textAlignVertical: 'bottom',
    fontWeight: 'bold',
  },
  tip: {
    textAlignVertical: 'bottom',
    fontWeight: 'bold',
    paddingLeft: 15,
    paddingRight: 15,
    paddingBottom: 15,
  },
  btns: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingBottom: 15,
    paddingLeft: 15,
    // paddingRight: 15,
  },
  btn: {
    flex: 1,
    paddingTop: 10,
    paddingBottom: 10,
    paddingLeft: 10,
    paddingRight: 10,
    alignItems: 'center',
    borderRadius: 4,
    marginRight: 15,
  },
})

export default PactModal

