import { forwardRef, useImperativeHandle, useRef } from 'react'
import { Platform, ScrollView, View } from 'react-native'
import Popup, { type PopupType } from '@/components/common/Popup'
import { useI18n } from '@/lang'

import SettingLyricProgress from './settings/SettingLyricProgress'
import SettingVolume from './settings/SettingVolume'
import SettingEqualizer from './settings/SettingEqualizer'
import SettingPlaybackRate from './settings/SettingPlaybackRate'
import SettingLrcFontSize from './settings/SettingLrcFontSize'
import SettingLrcAlign from './settings/SettingLrcAlign'

export interface SettingPopupProps {
  direction: 'vertical' | 'horizontal'
}

export interface SettingPopupType {
  show: () => void
}

export default forwardRef<SettingPopupType, SettingPopupProps>(({ direction }, ref) => {
  const popupRef = useRef<PopupType>(null)
  // console.log('render import export')
  const t = useI18n()

  useImperativeHandle(ref, () => ({
    show() {
      popupRef.current?.setVisible(true)
    },
  }))


  return (
    <Popup ref={popupRef} title={t('play_detail_setting_title')}>
      <ScrollView>
        <View onStartShouldSetResponder={() => true}>
          <SettingLyricProgress />
          <SettingVolume />
          {Platform.OS != 'ios' && <SettingEqualizer />}
          <SettingPlaybackRate />
          <SettingLrcFontSize direction={direction} />
          <SettingLrcAlign />
        </View>
      </ScrollView>
    </Popup>
  )
})
