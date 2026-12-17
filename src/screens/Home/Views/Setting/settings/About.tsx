import { memo } from 'react'
import { View, TouchableOpacity } from 'react-native'

import Section from '../components/Section'

import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import { useI18n } from '@/lang'
import Text from '@/components/common/Text'
import { showPactModal } from '@/core/common'

export default memo(() => {
  const theme = useTheme()
  const t = useI18n()

  const openPactModal = () => {
    showPactModal()
  }

  return (
    <Section title={t('setting_about')}>
      <View style={styles.part}>
        <Text style={styles.boldText}>{t('app_name')}</Text>
        <Text style={styles.text}>{' '}v{process.versions.app}</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>「云商」取意「云端清商」，{t('app_name')}是一款专注纯净聆听体验的本地与在线音乐播放器。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>支持多音源聚合检索、自定义音源扩展、歌单管理、本地离线缓存、状态栏与桌面歌词、均衡器音效以及个性化听歌统计。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}><Text style={styles.boldText}>纯净无扰</Text>：{t('app_name')}不含开屏广告、弹窗推广或任何商业引流，只为保留安静舒适的听歌空间。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}><Text style={styles.boldText}>版权说明</Text>：本软件仅用于个人学习、技术交流与音乐欣赏体验，不存储或提供版权音频文件。音乐创作不易，请尊重版权，支持正版音乐平台。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.text}>你已阅读并同意{t('app_name')}的</Text>
        <TouchableOpacity onPress={openPactModal}>
          <Text style={styles.linkText} color={theme['c-primary-font']}>使用与许可协议</Text>
        </TouchableOpacity>
        <Text style={styles.text}>。</Text>
      </View>
      <View style={styles.part}>
        <Text style={styles.signature} color={theme['c-font-label']}>{t('app_name')} · 听见云端清商之音</Text>
      </View>
    </Section>
  )
})

const styles = createStyle({
  part: {
    marginLeft: 15,
    marginRight: 15,
    marginBottom: 10,
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  text: {
    fontSize: 14,
    lineHeight: 22,
    textAlignVertical: 'bottom',
  },
  boldText: {
    fontSize: 14,
    lineHeight: 22,
    fontWeight: 'bold',
    textAlignVertical: 'bottom',
  },
  linkText: {
    fontSize: 14,
    lineHeight: 22,
    textDecorationLine: 'underline',
    textAlignVertical: 'bottom',
  },
  signature: {
    fontSize: 13,
    marginTop: 4,
  },
})
