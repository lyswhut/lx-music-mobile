import { useEffect } from 'react'
import { useWindowDimensions } from 'react-native'

import PlayerSheet from './PlayerSheet'
import PlayerLayout from './Vertical'
import PageContent from '@/components/PageContent'
import StatusBar from '@/components/common/StatusBar'
import { setComponentId, removeComponentId } from '@/core/common'
import { COMPONENT_IDS } from '@/config/constant'

export default ({ componentId }: { componentId: string }) => {
  const { width, height } = useWindowDimensions()
  const layout = width >= 840 ? 'wide' : width >= 600 ? 'medium' : 'narrow'

  useEffect(() => {
    setComponentId(COMPONENT_IDS.playDetail, componentId)
    return () => { removeComponentId(componentId) }
  }, [componentId])

  return (
    <PlayerSheet componentId={componentId}>
      <PageContent>
        <StatusBar />
        <PlayerLayout componentId={componentId} layout={layout} compact={height < 520} />
      </PageContent>
    </PlayerSheet>
  )
}
