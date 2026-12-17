import { useState, type ReactNode } from 'react'
import Button, { type BtnProps } from './Button'
import Menu, { type MenuProps, type Menus } from './Menu'

export interface DorpDownMenuProps<T extends Menus> extends Omit<MenuProps<T>, 'onHide'> {
  children: ReactNode
  btnStyle?: BtnProps['style']
}

export default <T extends Menus>({ children, btnStyle, ...menu }: DorpDownMenuProps<T>) => {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button style={btnStyle} onPress={() => { setOpen(true) }}>{children}</Button>
      {open && <Menu {...menu} onHide={() => { setOpen(false) }} />}
    </>
  )
}
