import { useEffect, useRef, useState } from 'react'
import { TouchableOpacity } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import GlassSheet, { type GlassSheetType } from '@/components/common/GlassSheet'
import { useI18n } from '@/lang'
import { useTheme } from '@/store/theme/hook'

import ListMenu, { type ListMenuType } from './ListMenu'
import ListNameEdit, { type ListNameEditType } from './ListNameEdit'
import List from './List'
import ListImportExport, { type ListImportExportType } from './ListImportExport'
import { handleRemove, handleSync } from './listAction'
import ListMusicSort, { type ListMusicSortType } from './ListMusicSort'
import DuplicateMusic, { type DuplicateMusicType } from './DuplicateMusic'


export default () => {
  const t = useI18n()
  const theme = useTheme()
  const sheet = useRef<GlassSheetType>(null)
  const [visible, setVisible] = useState(false)
  const listMenuRef = useRef<ListMenuType>(null)
  const listNameEditRef = useRef<ListNameEditType>(null)
  const listMusicSortRef = useRef<ListMusicSortType>(null)
  const duplicateMusicRef = useRef<DuplicateMusicType>(null)
  const listImportExportRef = useRef<ListImportExportType>(null)

  useEffect(() => {
    const changeVisible = (open: boolean) => {
      if (open) setVisible(true)
      else sheet.current?.dismiss()
    }
    global.app_event.on('changeLoveListVisible', changeVisible)

    return () => {
      global.app_event.off('changeLoveListVisible', changeVisible)
    }
  }, [])

  if (!visible) return null
  return (
    <>
      <GlassSheet ref={sheet} title={t('nav_love')} onClose={() => { setVisible(false) }}
        action={<TouchableOpacity accessibilityLabel={t('list_create')} accessibilityRole="button"
          hitSlop={8} onPress={() => { listNameEditRef.current?.showCreate(0) }}>
          <MaterialIcons name="add" size={26} color={theme['c-primary']} />
        </TouchableOpacity>}>
        <List onShowMenu={info => listMenuRef.current?.show(info)} />
      </GlassSheet>
      <ListNameEdit ref={listNameEditRef} />
      <ListMusicSort ref={listMusicSortRef} />
      <DuplicateMusic ref={duplicateMusicRef} />
      <ListImportExport ref={listImportExportRef} />
      <ListMenu
        ref={listMenuRef}
        onNew={index => listNameEditRef.current?.showCreate(index)}
        onRename={info => listNameEditRef.current?.show(info)}
        onSort={info => listMusicSortRef.current?.show(info)}
        onDuplicateMusic={info => duplicateMusicRef.current?.show(info)}
        onImport={(info, position) => listImportExportRef.current?.import(info, position)}
        onExport={(info, position) => listImportExportRef.current?.export(info, position)}
        onRemove={info => { handleRemove(info) }}
        onSync={info => { handleSync(info) }}
        onSelectLocalFile={(info, position) => listImportExportRef.current?.selectFile(info, position)}
      />
    </>
  )
}
