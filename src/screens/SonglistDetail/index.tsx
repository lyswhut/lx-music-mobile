import { useEffect } from 'react'
import BottomDock from '@/components/BottomDock'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { COMPONENT_IDS } from '@/config/constant'
import { setComponentId } from '@/core/common'
import { pop } from '@/navigation'
import { type ListInfoItem } from '@/store/songlist/state'
import useWindowSize from '@/utils/hooks/useWindowSize'
import MusicList from './MusicList'
import { ListInfoContext } from './state'

export default ({ componentId, info }: { componentId: string, info: ListInfoItem }) => {
  const { width, height } = useWindowSize()
  const coverSize = Math.min(236, width - 40, Math.round(height * 0.42))

  useEffect(() => {
    setComponentId(COMPONENT_IDS.songlistDetail, componentId)
  }, [componentId])

  const back = () => { void pop(componentId) }

  return (
    <PageContent>
      <StatusBar />
      <BottomDock onNavigate={id => {
        if (id == 'nav_search') global.app_event.searchFromSonglist(info)
        back()
      }}>
        <ListInfoContext.Provider value={info}>
          <MusicList coverSize={coverSize} onBack={back} />
        </ListInfoContext.Provider>
      </BottomDock>
    </PageContent>
  )
}
