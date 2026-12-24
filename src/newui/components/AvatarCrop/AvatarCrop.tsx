import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActivityIndicator,
  BackHandler,
  Image,
  PanResponder,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native'
import Svg, { Circle, Path } from 'react-native-svg'

import { NEW_UI_SHEET_NAME } from '@/newui/const'
import { useSafeArea } from '@/newui/hooks/useSafeArea'
import {
  ART_INK,
  AVATAR_CROP,
  FONT_SIZE,
  FONT_WEIGHT,
  Z_LAYER,
} from '@/newui/theme'
import {
  getAvatarSourceSize,
  showNewUiToast,
  withAlpha,
  type AvatarCropRect,
} from '@/newui/utils'

import { GhostButton } from '../GhostButton'

export interface AvatarCropProps {
  /** 待裁剪源图（本机文件路径）；null = 未在裁剪，组件不渲染 */
  source: string | null
  /** 保存中：挡重入，确认钮转进行中态 */
  saving?: boolean
  /** 确认：回传 EXIF 归正后源图像素坐标下的方形裁剪区 */
  onConfirm: (rect: AvatarCropRect) => void
  /** 取消（Android 返回键也走这里） */
  onCancel: () => void
}

/** 图片变换：在「cover 基准」之上的缩放与平移（屏幕 px） */
interface CropView {
  tx: number
  ty: number
  zoom: number
}

/** 舞台度量 + 按 cover 基准算出的图片基准尺寸 */
interface CropMetrics {
  baseW: number
  baseH: number
  cropSize: number
}

const EMPTY_VIEW: CropView = { tx: 0, ty: 0, zoom: 1 }
const EMPTY_METRICS: CropMetrics = { baseW: 0, baseH: 0, cropSize: 0 }

/** 本机文件路径补 file://（与 BrandAvatar 同规则） */
const toImageSource = (uri: string) => ({ uri: uri.startsWith('/') ? 'file://' + uri : uri })

const distanceOf = (
  a: { pageX: number, pageY: number },
  b: { pageX: number, pageY: number },
): number => Math.hypot(a.pageX - b.pageX, a.pageY - b.pageY)

/**
 * 头像圆形裁剪层：全屏深底 + 居中圆窗（圆外压暗），图片按 cover 基准铺满圆窗，
 * 支持单指拖动、双指缩放（1 ~ maxZoom）；确认时把圆窗换算成源图像素坐标交给父级去裁剪。
 * 只在 source 有值时渲染，挂在「修改」浮层之上（Z_LAYER.avatarCrop）。
 */
export const AvatarCrop = ({ source, saving = false, onConfirm, onCancel }: AvatarCropProps) => {
  const insets = useSafeArea()
  const [imgSize, setImgSize] = useState<{ width: number, height: number } | null>(null)
  const [stage, setStage] = useState({ width: 0, height: 0 })
  const [view, setView] = useState<CropView>(EMPTY_VIEW)

  // 手势与确认都在事件里读取最新值，用 ref 镜像避免闭包拿到旧 state
  const viewRef = useRef<CropView>(EMPTY_VIEW)
  viewRef.current = view
  const metricsRef = useRef<CropMetrics>(EMPTY_METRICS)
  // 父级回调可能随 saving 变化，取最新引用即可，不参与依赖
  const cancelRef = useRef(onCancel)
  cancelRef.current = onCancel

  // 换源图：重置变换并读尺寸（EXIF 已归正）；读不出就提示并退回
  useEffect(() => {
    setImgSize(null)
    setView(EMPTY_VIEW)
    viewRef.current = EMPTY_VIEW
    if (source == null) return
    let alive = true
    getAvatarSourceSize(source)
      .then(size => {
        if (alive) setImgSize(size)
      })
      .catch(() => {
        if (!alive) return
        showNewUiToast(NEW_UI_SHEET_NAME.avatarErrRead)
        cancelRef.current()
      })
    return () => {
      alive = false
    }
  }, [source])

  // 圆窗直径取舞台短边减留白；舞台未量出前为 0
  const cropSize = useMemo(() => {
    if (stage.width <= 0 || stage.height <= 0) return 0
    return Math.max(120, Math.min(stage.width, stage.height) - AVATAR_CROP.stagePadding * 2)
  }, [stage.width, stage.height])

  // cover 基准：短边刚好铺满圆窗，另两边溢出可拖动
  const metrics = useMemo<CropMetrics>(() => {
    if (imgSize == null || cropSize <= 0) return EMPTY_METRICS
    const baseScale = cropSize / Math.min(imgSize.width, imgSize.height)
    return {
      baseW: imgSize.width * baseScale,
      baseH: imgSize.height * baseScale,
      cropSize,
    }
  }, [imgSize, cropSize])

  /** 钳位：缩放落在 [1, maxZoom]，平移保证圆窗始终被图片盖满 */
  const clampView = useCallback((next: CropView): CropView => {
    const { baseW, baseH, cropSize: side } = metricsRef.current
    if (side <= 0 || baseW <= 0 || baseH <= 0) return { tx: 0, ty: 0, zoom: 1 }
    const zoom = Math.min(AVATAR_CROP.maxZoom, Math.max(1, next.zoom))
    const maxTx = Math.max(0, (baseW * zoom - side) / 2)
    const maxTy = Math.max(0, (baseH * zoom - side) / 2)
    return {
      zoom,
      tx: Math.min(maxTx, Math.max(-maxTx, next.tx)),
      ty: Math.min(maxTy, Math.max(-maxTy, next.ty)),
    }
  }, [])

  const moveView = useCallback((next: CropView) => {
    const clamped = clampView(next)
    viewRef.current = clamped
    setView(clamped)
  }, [clampView])

  // 度量变化（首次量出 / 旋转）：先把变换钳回合法范围
  useEffect(() => {
    metricsRef.current = metrics
    moveView(viewRef.current)
  }, [metrics, moveView])

  const gestureRef = useRef({
    mode: 'drag' as 'drag' | 'pinch',
    startTx: 0,
    startTy: 0,
    startZoom: 1,
    startDist: 1,
    anchorX: 0,
    anchorY: 0,
  })

  const panResponder = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: () => true,
    onPanResponderTerminationRequest: () => false,
    onPanResponderGrant: evt => {
      const touches = evt.nativeEvent.touches
      const current = viewRef.current
      if (touches.length >= 2) {
        gestureRef.current = {
          mode: 'pinch',
          startTx: current.tx,
          startTy: current.ty,
          startZoom: current.zoom,
          startDist: Math.max(1, distanceOf(touches[0], touches[1])),
          anchorX: 0,
          anchorY: 0,
        }
        return
      }
      const touch = touches[0]
      gestureRef.current = {
        mode: 'drag',
        startTx: current.tx,
        startTy: current.ty,
        startZoom: current.zoom,
        startDist: 1,
        anchorX: touch?.pageX ?? 0,
        anchorY: touch?.pageY ?? 0,
      }
    },
    onPanResponderMove: evt => {
      const touches = evt.nativeEvent.touches
      // 双指：以两指间距比缩放（以圆窗中心为基准，不跟随焦点，行为更可预期）
      if (touches.length >= 2) {
        const dist = Math.max(1, distanceOf(touches[0], touches[1]))
        if (gestureRef.current.mode !== 'pinch') {
          const current = viewRef.current
          gestureRef.current = {
            mode: 'pinch',
            startTx: current.tx,
            startTy: current.ty,
            startZoom: current.zoom,
            startDist: dist,
            anchorX: 0,
            anchorY: 0,
          }
        }
        const g = gestureRef.current
        moveView({ tx: g.startTx, ty: g.startTy, zoom: g.startZoom * (dist / g.startDist) })
        return
      }
      const touch = touches[0]
      if (touch == null) return
      // 从双指回到单指：以当前点为新基准，避免图片跳一下
      if (gestureRef.current.mode !== 'drag') {
        const current = viewRef.current
        gestureRef.current = {
          mode: 'drag',
          startTx: current.tx,
          startTy: current.ty,
          startZoom: current.zoom,
          startDist: 1,
          anchorX: touch.pageX,
          anchorY: touch.pageY,
        }
        return
      }
      const g = gestureRef.current
      moveView({
        tx: g.startTx + (touch.pageX - g.anchorX),
        ty: g.startTy + (touch.pageY - g.anchorY),
        zoom: g.startZoom,
      })
    },
  }), [moveView])

  // Android 返回键：裁剪层优先于下面的浮层；保存中吞掉
  useEffect(() => {
    if (source == null) return
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!saving) cancelRef.current()
      return true
    })
    return () => subscription.remove()
  }, [source, saving])

  const handleLayout = useCallback((e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout
    setStage(prev => (prev.width === width && prev.height === height ? prev : { width, height }))
  }, [])

  /**
   * 圆窗 → 源图坐标：
   * 图片显示尺寸 = 基准尺寸 × zoom，居中后叠加 (tx, ty)；圆窗中心与图片中心重合，
   * 故圆窗左上角相对图片左上角的偏移除以显示缩放比即得源图像素坐标。
   */
  const handleConfirm = useCallback(() => {
    if (saving) return
    const size = imgSize
    const { baseW, baseH, cropSize: side } = metricsRef.current
    if (size == null || side <= 0 || baseW <= 0 || baseH <= 0) return
    const current = viewRef.current
    const scale = (baseW * current.zoom) / size.width
    const srcSize = Math.min(side / scale, Math.min(size.width, size.height))
    const offsetX = (baseW * current.zoom - side) / 2 - current.tx
    const offsetY = (baseH * current.zoom - side) / 2 - current.ty
    const maxX = Math.max(0, size.width - srcSize)
    const maxY = Math.max(0, size.height - srcSize)
    onConfirm({
      x: Math.min(maxX, Math.max(0, offsetX / scale)),
      y: Math.min(maxY, Math.max(0, offsetY / scale)),
      size: srcSize,
    })
  }, [imgSize, onConfirm, saving])

  if (source == null) return null

  const ready = imgSize != null && cropSize > 0 && stage.width > 0 && stage.height > 0
  const radius = cropSize / 2
  const centerX = stage.width / 2
  const centerY = stage.height / 2
  // 外矩形 + 圆形子路径：evenodd 在圆内挖空，圆外压暗
  const dimPath = `M0 0H${stage.width}V${stage.height}H0Z `
    + `M${centerX - radius},${centerY}a${radius},${radius} 0 1,0 ${radius * 2},0a${radius},${radius} 0 1,0 ${-radius * 2},0Z`

  return (
    <View style={styles.root}>
      <View style={[styles.header, { paddingTop: insets.top + AVATAR_CROP.headerPaddingTop }]}>
        <Text style={styles.title}>{NEW_UI_SHEET_NAME.avatarCropTitle}</Text>
        <Text style={styles.sub}>{NEW_UI_SHEET_NAME.avatarCropSub}</Text>
      </View>

      <View
        style={styles.stage}
        onLayout={handleLayout}
        {...panResponder.panHandlers}
      >
        {ready && (
          <View
            style={{
              width: metrics.baseW * view.zoom,
              height: metrics.baseH * view.zoom,
              transform: [{ translateX: view.tx }, { translateY: view.ty }],
            }}
          >
            <Image
              source={toImageSource(source)}
              style={styles.image}
              resizeMode="cover"
            />
          </View>
        )}
        {!ready && <ActivityIndicator color={ART_INK.fg} />}

        {ready && (
          <Svg
            pointerEvents="none"
            width={stage.width}
            height={stage.height}
            style={StyleSheet.absoluteFill}
          >
            <Path
              d={dimPath}
              fill={withAlpha(ART_INK.veil, AVATAR_CROP.veilAlpha)}
              fillRule="evenodd"
            />
            <Circle
              cx={centerX}
              cy={centerY}
              r={radius}
              fill="none"
              stroke={withAlpha(ART_INK.fg, AVATAR_CROP.ringAlpha)}
              strokeWidth={AVATAR_CROP.ringWidth}
            />
          </Svg>
        )}
      </View>

      <View style={[styles.actions, { paddingBottom: insets.bottom + 20 }]}>
        <GhostButton
          label={NEW_UI_SHEET_NAME.avatarCropCancel}
          onPress={onCancel}
          disabled={saving}
          fill={false}
          style={styles.action}
        />
        <GhostButton
          label={saving ? NEW_UI_SHEET_NAME.avatarCropSaving : NEW_UI_SHEET_NAME.avatarCropConfirm}
          onPress={handleConfirm}
          disabled={saving || !ready}
          solid
          fill={false}
          style={styles.action}
        />
      </View>
    </View>
  )
}

AvatarCrop.displayName = 'NewUIAvatarCrop'

const styles = StyleSheet.create({
  /** 全屏覆盖层：始终深底，压过「修改」浮层 */
  root: {
    ...StyleSheet.absoluteFillObject,
    zIndex: Z_LAYER.avatarCrop,
    backgroundColor: ART_INK.wip,
  },
  header: {
    paddingHorizontal: AVATAR_CROP.headerPaddingX,
  },
  title: {
    color: ART_INK.fg,
    fontSize: FONT_SIZE.heading,
    fontWeight: FONT_WEIGHT.black,
  },
  sub: {
    marginTop: AVATAR_CROP.subMarginTop,
    color: withAlpha(ART_INK.fg, 0.55),
    fontSize: FONT_SIZE.smallLg,
  },
  /** 图片舞台：居中、裁掉溢出部分；手势挂在这一层 */
  stage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  actions: {
    flexDirection: 'row',
    gap: AVATAR_CROP.actionsGap,
    paddingHorizontal: AVATAR_CROP.actionsPaddingX,
    paddingTop: AVATAR_CROP.actionsPaddingTop,
  },
  action: {
    flex: 1,
  },
})
