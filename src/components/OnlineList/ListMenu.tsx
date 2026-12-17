import { useRef, useImperativeHandle, forwardRef, useState } from 'react'
import { useI18n } from '@/lang'
import Menu, { SongHeading, type Menus } from '@/components/common/Menu'
import { hasDislike } from '@/core/dislikeList'
import { downloadLabel, downloadSong } from '@/core/music/offline'
import { hasMusicUrlByMusic } from '@/utils/data'

export interface SelectInfo {
  musicInfo: LX.Music.MusicInfoOnline
  selectedList: LX.Music.MusicInfoOnline[]
  index: number
  single: boolean
}
const initSelectInfo = {}
// The shared Menu uses the action key to pick its icon.
const radioAction = 'sync'

const hasUrlCache = async(musicInfo: LX.Music.MusicInfo) => {
  return hasMusicUrlByMusic(musicInfo)
}
export interface ListMenuProps {
  onSelect: (selectInfo: SelectInfo) => void
  onPlay: (selectInfo: SelectInfo) => void
  onPlayLater: (selectInfo: SelectInfo) => void
  onTrackRadio: (selectInfo: SelectInfo) => void
  onAdd: (selectInfo: SelectInfo) => void
  onToggleSource: (selectInfo: SelectInfo) => void
  onSearchSinger: (selectInfo: SelectInfo) => void
  onCopyName: (selectInfo: SelectInfo) => void
  onMusicSourceDetail: (selectInfo: SelectInfo) => void
  onRemoveCache: (selectInfo: SelectInfo) => void
  onDislikeMusic: (selectInfo: SelectInfo) => void
}
export interface ListMenuType {
  show: (selectInfo: SelectInfo) => void
}

export default forwardRef<ListMenuType, ListMenuProps>((props: ListMenuProps, ref) => {
  const t = useI18n()
  const [visible, setVisible] = useState(false)
  const selectInfoRef = useRef<SelectInfo>(initSelectInfo as SelectInfo)
  const [menus, setMenus] = useState<Menus>([])

  useImperativeHandle(ref, () => ({
    show(selectInfo) {
      selectInfoRef.current = selectInfo
      if (selectInfo.selectedList.length) {
        setMenus([
          { action: 'playLater', label: t('play_later') },
        ])
      } else handleSetMenu(selectInfo.musicInfo)
      setVisible(true)
    },
  }))

  const handleSetMenu = (musicInfo: LX.Music.MusicInfo) => {
    let has_url_cache = false
    const menu = [
      { action: 'play', label: t('play') },
      { action: 'playLater', label: t('play_later') },
      { action: radioAction, label: t('autoplay_radio_menu') },
      { action: 'download', label: downloadLabel(musicInfo.id) },
      { action: 'add', label: t('add_to') },
      { action: 'toggleSource', label: t('quick_toggle_source') },
      { action: 'searchSinger', label: t('search_singer'), disabled: !musicInfo.singer.trim() },
      { action: 'select', label: t('list_selection_start') },
      { action: 'copyName', label: t('copy_name') },
      { action: 'musicSourceDetail', label: t('music_source_detail') },
      { action: 'removeCache', disabled: !has_url_cache, label: t('list_remove_cache') },
      { action: 'dislike', label: t('dislike'), disabled: hasDislike(musicInfo) },
    ]
    setMenus(menu)
    void hasUrlCache(musicInfo).then((_has_url_cache) => {
      let isUpdated = false
      if (has_url_cache != _has_url_cache) {
        has_url_cache = _has_url_cache
        menu[menu.findIndex(m => m.action == 'removeCache')].disabled = !has_url_cache
        isUpdated ||= true
      }

      if (isUpdated && selectInfoRef.current.musicInfo == musicInfo && !selectInfoRef.current.selectedList.length) setMenus([...menu])
    })
  }

  const handleMenuPress = ({ action }: typeof menus[number]) => {
    const selectInfo = selectInfoRef.current
    switch (action) {
      case 'select':
        props.onSelect(selectInfo)
        break
      case 'play':
        props.onPlay(selectInfo)
        break
      case 'playLater':
        props.onPlayLater(selectInfo)
        break
      case radioAction:
        props.onTrackRadio(selectInfo)
        break
      case 'download':
        downloadSong(selectInfo.musicInfo)
        break
      case 'add':
        props.onAdd(selectInfo)
        break
      case 'toggleSource':
        props.onToggleSource(selectInfo)
        break
      case 'searchSinger':
        props.onSearchSinger(selectInfo)
        break
      case 'copyName':
        props.onCopyName(selectInfo)
        break
      case 'musicSourceDetail':
        props.onMusicSourceDetail(selectInfo)
        // setVIsibleMusicPosition(true)
        break
      case 'removeCache':
        props.onRemoveCache(selectInfo)
        break
      case 'dislike':
        props.onDislikeMusic(selectInfo)
        break
      default:
        break
    }
  }

  if (!visible) return null
  const { musicInfo, selectedList } = selectInfoRef.current
  return <Menu menus={menus} onPress={handleMenuPress} onHide={() => { setVisible(false) }}
    title={selectedList.length ? t('list_selection_count', { num: selectedList.length }) : <SongHeading song={musicInfo} />} />
})
