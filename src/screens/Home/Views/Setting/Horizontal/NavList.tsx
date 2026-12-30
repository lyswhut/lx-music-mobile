import { useState } from 'react'
import NavList from '../Vertical/NavList'
import { getActiveTarget, type SettingTarget } from '../Vertical/sections'

export default ({ onChangeId }: { onChangeId: (target: SettingTarget) => void }) => {
  const [active, setActive] = useState(getActiveTarget)

  const select = (target: SettingTarget) => {
    setActive(target)
    onChangeId(target)
  }

  return <NavList active={active} onSelect={select} />
}
