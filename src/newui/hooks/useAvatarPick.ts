import { useCallback, useRef, useState } from 'react'
import { Keyboard } from 'react-native'

import {
  NEW_UI_AVATAR_CROP_QUALITY,
  NEW_UI_AVATAR_CROP_SIZE,
  NEW_UI_AVATAR_EXTS,
  NEW_UI_AVATAR_MAX_BYTES,
  NEW_UI_SHEET_NAME,
} from '@/newui/const'
import {
  cropAvatarImage,
  showNewUiToast,
  type AvatarCropRect,
} from '@/newui/utils'
import { extname, mkdir, moveFile, privateStorageDirectoryPath, selectFile, stat, unlink } from '@/utils/fs'
import { log } from '@/utils/log'

import { useNickName } from './useNickName'

/**
 * 头像文件落点：应用私有目录下单独一格。选中的文件先被系统选择器复制到这里，
 * 这一格整体可清、不与别的存盘混淆。
 */
const AVATAR_DIR = `${privateStorageDirectoryPath}/newui-avatar`

/** 取消 / 兜底都静默 */
const removeQuietly = async(path?: string | null): Promise<void> => {
  if (path == null || path.length === 0) return
  await unlink(path).catch(() => {
    // best-effort：删不掉只留一份垃圾文件，不影响头像显示与后续替换
  })
}

export interface NewUiAvatarPick {
  /** 系统选择器正开着 / 正在复制（挡连点） */
  picking: boolean
  /** 已选好、等待裁剪的暂存图；null = 裁剪层关闭 */
  cropSource: string | null
  /** 裁剪并落盘进行中 */
  cropSaving: boolean
  /** 选一张本机图片 → 复制进私有目录 → 打开圆形裁剪层 */
  pickAvatar: () => Promise<void>
  /** 确认裁剪：按源图坐标裁成小方形 JPEG → 换头像（即时生效） */
  confirmCrop: (rect: AvatarCropRect) => Promise<void>
  /** 放弃裁剪：删掉暂存图 */
  cancelCrop: () => Promise<void>
  /** 改回昵称首字：清状态 + 删旧文件（即时生效） */
  resetAvatar: () => Promise<void>
}

/**
 * 头像的选图 / 裁剪 / 改回动作。
 * 选图上限 20MB，选中后先落到暂存名并打开圆形裁剪层；确认时由原生模块裁成 512×512 JPEG，
 * 再记路径（AsyncStorage 只存路径，不存 base64）并删掉暂存图与旧图。
 */
export const useAvatarPick = (): NewUiAvatarPick => {
  const { avatarUri, setAvatar, clearAvatar } = useNickName()
  const [picking, setPicking] = useState(false)
  const [cropSource, setCropSource] = useState<string | null>(null)
  const [cropSaving, setCropSaving] = useState(false)
  // state 更新到重渲染之间有空档，连点会重复触发；用 ref 同步挡
  const pickingRef = useRef(false)
  const cropSavingRef = useRef(false)

  const pickAvatar = useCallback(async() => {
    if (pickingRef.current) return
    pickingRef.current = true
    // 打开系统选择器前先收起键盘，回来时裁剪层才不会被输入法顶住
    Keyboard.dismiss()
    setPicking(true)
    let copied: string | undefined
    try {
      // 目录不存在时 openDocument 的复制会失败，先建（已存在也调一次，幂等）
      await mkdir(AVATAR_DIR).catch(() => {
        // 建不出不在此报，真选不中会走下面的统一提示
      })
      const file = await selectFile({ extTypes: [...NEW_UI_AVATAR_EXTS], toPath: AVATAR_DIR })
      copied = file?.data
      // 用户没挑就算取消，不报错
      if (copied == null || copied.length === 0) return

      // 选择器已过滤类型，但 provider 可能回别的，不合类型不留副本
      const ext = extname(copied).toLowerCase()
      if (!NEW_UI_AVATAR_EXTS.some(e => e === ext)) {
        await removeQuietly(copied)
        showNewUiToast(NEW_UI_SHEET_NAME.avatarErrNotImage)
        return
      }
      // 先按选择器回传的原文件大小判，超了不留副本
      if (file != null && file.size > NEW_UI_AVATAR_MAX_BYTES) {
        await removeQuietly(copied)
        showNewUiToast(NEW_UI_SHEET_NAME.avatarErrTooLarge)
        return
      }
      // 暂存名带时间戳：同一张图换回来时 URI 不同，避免图片缓存拿旧图
      const pending = `${AVATAR_DIR}/avatar-pending-${Date.now()}.${ext}`
      await moveFile(copied, pending)
      copied = undefined
      const landed = await stat(pending).catch(() => null)
      if (landed == null || !landed.isFile) throw new Error('avatar file not found after move')
      // 复判落盘体积（选择器回 0 / 拿不到 size 时以真实文件为准）
      if (landed.size > NEW_UI_AVATAR_MAX_BYTES) {
        await removeQuietly(pending)
        showNewUiToast(NEW_UI_SHEET_NAME.avatarErrTooLarge)
        return
      }
      // 不直接换头像：先打开圆形裁剪层，确认后再产出小图
      setCropSource(pending)
    } catch (err: any) {
      log.warn('pick newui avatar failed: ' + String(err?.message ?? err))
      if (copied != null) await removeQuietly(copied)
      showNewUiToast(NEW_UI_SHEET_NAME.avatarErrRead)
    } finally {
      pickingRef.current = false
      setPicking(false)
    }
  }, [])

  const confirmCrop = useCallback(async(rect: AvatarCropRect) => {
    const src = cropSource
    if (src == null || cropSavingRef.current) return
    cropSavingRef.current = true
    setCropSaving(true)
    const target = `${AVATAR_DIR}/avatar-${Date.now()}.jpg`
    try {
      await cropAvatarImage(src, target, rect, NEW_UI_AVATAR_CROP_SIZE, NEW_UI_AVATAR_CROP_QUALITY)
      const landed = await stat(target).catch(() => null)
      if (landed == null || !landed.isFile || landed.size === 0) {
        throw new Error('cropped avatar not found')
      }
      const before = avatarUri
      setAvatar(target)
      setCropSource(null)
      // 换头像成功后再清暂存图与旧图，避免中途失败出现空档
      await removeQuietly(src)
      if (before != null && before !== target) await removeQuietly(before)
      showNewUiToast(NEW_UI_SHEET_NAME.avatarSaved)
    } catch (err: any) {
      log.warn('crop newui avatar failed: ' + String(err?.message ?? err))
      await removeQuietly(target)
      // 裁剪层保持打开：可以重试，也可以取消
      showNewUiToast(NEW_UI_SHEET_NAME.avatarCropFailed)
    } finally {
      cropSavingRef.current = false
      setCropSaving(false)
    }
  }, [avatarUri, cropSource, setAvatar])

  const cancelCrop = useCallback(async() => {
    if (cropSavingRef.current) return
    const src = cropSource
    setCropSource(null)
    await removeQuietly(src)
  }, [cropSource])

  const resetAvatar = useCallback(async() => {
    // 本来就没图：只提示，不写存储
    if (avatarUri == null) {
      showNewUiToast(NEW_UI_SHEET_NAME.avatarResetSame)
      return
    }
    const before = avatarUri
    clearAvatar()
    await removeQuietly(before)
    showNewUiToast(NEW_UI_SHEET_NAME.avatarResetDone)
  }, [avatarUri, clearAvatar])

  return {
    picking,
    cropSource,
    cropSaving,
    pickAvatar,
    confirmCrop,
    cancelCrop,
    resetAvatar,
  }
}
