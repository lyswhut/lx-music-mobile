import { forwardRef, useImperativeHandle, useRef, useState } from 'react'
import { Keyboard, Platform, ScrollView, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import Image from '@/components/common/Image'
import { savePlaylistCover, usePlaylistCover } from '@/core/playlistCover'
import { useMusicList } from '@/store/list/hook'
import { pickPlaylistCover } from '@/utils/nativeModules/utils'
import GlassSheet from '@/components/common/GlassSheet'
import Input, { type InputType } from '@/components/common/Input'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { createUserList, updateUserList } from '@/core/list'
import { useI18n } from '@/lang'
import listState from '@/store/list/state'
import { useTheme } from '@/store/theme/hook'
import { useHorizontalMode } from '@/utils/hooks'
import { confirmDialog, toast } from '@/utils/tools'

export interface ListNameEditType {
  showCreate: (position: number) => void
  show: (listInfo: LX.List.UserListInfo) => void
}

const Cover = ({ id, draft, onChange }: {
  id: string
  draft?: string | null
  onChange: (photo: string | null) => void
}) => {
  const t = useI18n()
  const theme = useTheme()
  const tracks = useMusicList(id)
  const { custom, initial } = usePlaylistCover(id, tracks[0])
  const photo = draft === undefined ? custom : draft
  const choose = () => {
    Keyboard.dismiss()
    void pickPlaylistCover().then(uri => {
      if (uri) onChange(uri)
    }, () => { toast(t('library_cover_error')) })
  }
  return (
    <View style={styles.coverRow}>
      <SpringPressable accessibilityRole="button" accessibilityLabel={t('library_pick_cover')} onPress={choose}>
        <Image url={photo ?? initial} style={styles.cover} />
        <View style={[styles.badge, { backgroundColor: theme['c-primary'], borderColor: theme['c-content-background'] }]}>
          <MaterialIcons name="photo-camera" size={16} color="#fff" />
        </View>
      </SpringPressable>
      <View style={styles.choices}>
        <SpringPressable accessibilityRole="button" contentStyle={styles.choice} onPress={choose}>
          <Text color={theme['c-primary']} size={16} style={styles.caption}>{t('library_pick_cover')}</Text>
        </SpringPressable>
        <SpringPressable accessibilityRole="button" disabled={!photo} contentStyle={styles.choice} onPress={() => { onChange(null) }}>
          <Text size={14} color={photo ? theme['c-primary'] : theme['c-650']}>{t('library_first_cover')}</Text>
        </SpringPressable>
      </View>
    </View>
  )
}

export default forwardRef<ListNameEditType>((props, ref) => {
  const theme = useTheme()
  const t = useI18n()
  const [target, setTarget] = useState<number | LX.List.UserListInfo>()
  const input = useRef<InputType>(null)
  const horizontal = useHorizontalMode()
  const [text, setText] = useState('')
  const [draft, setDraft] = useState<string | null>()
  const [saving, setSaving] = useState(false)
  useImperativeHandle(ref, () => ({
    showCreate(position) {
      setText('')
      setDraft(undefined)
      setTarget(position)
    },
    show(list) {
      setText(list.name)
      setDraft(undefined)
      setTarget(list)
    },
  }), [])

  if (target == null) return null
  const name = text.trim()
  const disabled = saving || !name
  const close = () => { setTarget(undefined) }
  const save = async() => {
    if (disabled) return
    setSaving(true)
    try {
      let id: string
      if (typeof target == 'number') {
        if (listState.userList.some(l => l.name == name) && !await confirmDialog({ message: t('list_duplicate_tip') })) return
        const now = Date.now()
        id = 'userlist_' + now
        await createUserList(target, [{ id, name, locationUpdateTime: now }])
        setTarget({ id, name, locationUpdateTime: now })
      } else {
        id = target.id
        if (name != target.name) await updateUserList([{ ...target, name }])
      }
      if (draft !== undefined) await savePlaylistCover(id, draft)
      close()
    } catch {
      toast(t('library_save_error'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <GlassSheet title={t(typeof target == 'number' ? 'list_create' : 'library_edit')} onClose={close}
      action={<SpringPressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled}
        contentStyle={styles.save} onPress={() => { void save() }}>
        <Text size={16} color={disabled ? theme['c-500'] : theme['c-primary']} style={styles.caption}>{t('metadata_edit_modal_confirm')}</Text>
      </SpringPressable>}
      onShow={() => { if (!horizontal) requestAnimationFrame(() => { input.current?.focus() }) }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        {Platform.OS == 'android' && <Cover id={typeof target == 'number' ? '' : target.id} draft={draft} onChange={setDraft} />}
        <Input ref={input} selectTextOnFocus maxLength={100} size={17} value={text}
          placeholder={t('list_create_input_placeholder')} placeholderTextColor={theme['c-600']}
          onChangeText={setText} returnKeyType="done" onSubmitEditing={() => { void save() }}
          style={[styles.field, { backgroundColor: theme.isDark ? '#ffffff14' : '#77778c12' }]} />
      </ScrollView>
    </GlassSheet>
  )
})

const styles = StyleSheet.create({
  content: { paddingHorizontal: 20, paddingTop: 10, paddingBottom: 24, gap: 18 },
  coverRow: { flexDirection: 'row', alignItems: 'center', gap: 20 },
  cover: { width: 94, height: 94, borderRadius: 18 },
  badge: { position: 'absolute', right: -4, bottom: -3, width: 30, height: 30, borderRadius: 15, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  choices: { flex: 1 },
  choice: { minHeight: 44, justifyContent: 'center' },
  field: { height: 50, borderRadius: 15, paddingHorizontal: 16 },
  save: { minWidth: 52, minHeight: 44, alignItems: 'center', justifyContent: 'center', marginRight: 8 },
  caption: { fontWeight: '600' },
})
