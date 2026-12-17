import { forwardRef, useImperativeHandle, useState } from 'react'

import Basic from './settings/Basic'
import Player from './settings/Player'
import Source from './settings/Source'
import Other from './settings/Other'
import Sync from './settings/Sync'
import Backup from './settings/Backup'
import Advanced from './settings/Advanced'
import Version from './settings/Version'
import About from './settings/About'
import { getActiveTarget, type SettingTarget } from './Vertical/sections'

export type { SettingScreenIds } from './Vertical/sections'

const SyncAndBackup = () => (
  <>
    <Sync />
    <Backup />
  </>
)

const screens = {
  basic: Basic,
  player: Player,
  source: Source,
  other: Other,
  sync: SyncAndBackup,
  version: Version,
  about: About,
}

export const SettingDetail = ({ id, panel }: SettingTarget) => {
  if (id == 'advanced') return <Advanced panel={panel} />
  const Screen = screens[id]
  return <Screen />
}

export interface MainType {
  setActiveId: (target: SettingTarget) => void
}

const Main = forwardRef<MainType>((props, ref) => {
  const [target, setTarget] = useState(getActiveTarget)

  useImperativeHandle(ref, () => ({
    setActiveId(target) {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          setTarget(target)
        })
      })
    },
  }))

  return <SettingDetail {...target} />
})

export default Main
