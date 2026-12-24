/**
 * 头像裁剪的原生能力包装（UtilsModule.cropImage / getImageSize）。
 * 直接读 NativeModules：这两个方法只在 newui 头像链路使用，不动旧 utils 的模块出口。
 */
import { NativeModules } from 'react-native'

/** 源图像素坐标下的方形裁剪区（EXIF 方向已归正） */
export interface AvatarCropRect {
  x: number
  y: number
  /** 方形边长（源图像素） */
  size: number
}

export interface AvatarSourceSize {
  width: number
  height: number
}

interface UtilsAvatarModule {
  getImageSize: (path: string) => Promise<AvatarSourceSize>
  cropImage: (
    src: string,
    dest: string,
    x: number,
    y: number,
    size: number,
    outSize: number,
    quality: number,
  ) => Promise<void>
}

const { UtilsModule } = NativeModules as { UtilsModule?: Partial<UtilsAvatarModule> }

const requireModule = (): UtilsAvatarModule => {
  if (UtilsModule?.getImageSize == null || UtilsModule.cropImage == null) {
    throw new Error('UtilsModule avatar APIs unavailable')
  }
  return UtilsModule as UtilsAvatarModule
}

/** 读源图尺寸（EXIF 归正后）；拿不到合法宽高时抛错 */
export const getAvatarSourceSize = async(path: string): Promise<AvatarSourceSize> => {
  const size = await requireModule().getImageSize(path)
  if (size == null || !(size.width > 0) || !(size.height > 0)) {
    throw new Error('invalid avatar image size')
  }
  return size
}

/** 按方形区域裁剪源图，缩放到 outSize 并以 JPEG 写到 dest */
export const cropAvatarImage = async(
  src: string,
  dest: string,
  rect: AvatarCropRect,
  outSize: number,
  quality: number,
): Promise<void> => {
  await requireModule().cropImage(src, dest, rect.x, rect.y, rect.size, outSize, quality)
}
