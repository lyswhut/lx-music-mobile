import { useEffect, useRef } from 'react'
import { useWindowDimensions } from 'react-native'
import PageContent from '@/components/PageContent'
import TasteOnboardingModal from '@/components/TasteOnboardingModal'
import TimeoutExitEditModal, { type TimeoutExitEditModalType, useTimeInfo } from '@/components/TimeoutExitEditModal'
import PeekPreviewModal from '@/components/common/PeekPreviewModal'
import UndoSnackbar from '@/components/common/UndoSnackbar'
import { setComponentId } from '@/core/common'
import { initSystemSync } from '@/core/player/systemSync'
import { COMPONENT_IDS } from '@/config/constant'
import { useSettingValue } from '@/store/setting/hook'
import MinimalHome from './Minimal'
import Vertical from './Vertical'
import { navigations } from '@/navigation'

interface Props {
  componentId: string
}

export default ({ componentId }: Props) => {
  const { width } = useWindowDimensions()
  const minimalMode = useSettingValue('common.minimalMode')
  const timer = useRef<TimeoutExitEditModalType>(null)
  const timeInfo = useTimeInfo()
  useEffect(() => {
    setComponentId(COMPONENT_IDS.home, componentId)
    const events = global.app_event
    const openArtist: typeof events.openArtistDetail = params => {
      navigations.pushArtistAlbumScreen(componentId, { ...params, kind: 'artist' })
    }
    const openAlbum: typeof events.openAlbumDetail = params => {
      navigations.pushArtistAlbumScreen(componentId, { ...params, kind: 'album' })
    }
    const onShortcut: typeof events.systemShortcutAction = action => {
      if (action == 'sleep_timer') timer.current!.show()
    }
    events.on('openArtistDetail', openArtist)
    events.on('openAlbumDetail', openAlbum)
    events.on('openDrivingMode', navigations.showDrivingModeScreen)
    events.on('systemShortcutAction', onShortcut)
    // Register the listeners before consuming the cold-start shortcut.
    const stopSync = initSystemSync()
    return () => {
      stopSync()
      events.off('openArtistDetail', openArtist)
      events.off('openAlbumDetail', openAlbum)
      events.off('openDrivingMode', navigations.showDrivingModeScreen)
      events.off('systemShortcutAction', onShortcut)
    }
  }, [componentId])

  return (
    <PageContent>
      {minimalMode
        ? <MinimalHome componentId={componentId}><UndoSnackbar /></MinimalHome>
        : <Vertical wide={width >= 600}><UndoSnackbar /></Vertical>}
      <PeekPreviewModal />
      <TasteOnboardingModal />
      <TimeoutExitEditModal ref={timer} timeInfo={timeInfo} />
    </PageContent>
  )
}
