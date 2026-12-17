import { useImperativeHandle, forwardRef, useMemo, useRef } from 'react'
import { Animated, StyleSheet, View } from 'react-native'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'

import Modal, { type ModalType } from './Modal'
import Glass from './Glass'
import SpringPressable from './SpringPressable'
import { useKeyboard } from '@/utils/hooks'
import { createStyle } from '@/utils/tools'
import { useTheme } from '@/store/theme/hook'
import Text from './Text'

const styles = createStyle({
  centeredView: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 18,
  },
  modalView: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '80%',
    borderRadius: 26,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth * 1.5,
    elevation: 14,
    shadowColor: '#0e101c',
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.22,
    shadowRadius: 24,
  },
  header: {
    flexGrow: 0,
    flexShrink: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingLeft: 20,
    paddingRight: 14,
    paddingTop: 16,
    paddingBottom: 10,
  },
  title: {
    flex: 1,
    fontWeight: '700',
    letterSpacing: -0.25,
    paddingRight: 8,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: 'center',
    alignItems: 'center',
  },
})

export interface DialogProps {
  onHide?: () => void
  keyHide?: boolean
  bgHide?: boolean
  closeBtn?: boolean
  title?: string
  children: React.ReactNode | React.ReactNode[]
  height?: number | `${number}%`
}

export interface DialogType {
  setVisible: (visible: boolean) => void
}

export default forwardRef<DialogType, DialogProps>(({
  onHide,
  keyHide = true,
  bgHide = true,
  closeBtn = true,
  title = '',
  children,
  height,
}: DialogProps, ref) => {
  const theme = useTheme()
  const { keyboardShown, keyboardHeight } = useKeyboard()
  const modalRef = useRef<ModalType>(null)
  const anim = useRef(new Animated.Value(0)).current

  useImperativeHandle(ref, () => ({
    setVisible(visible: boolean) {
      if (visible) {
        anim.setValue(0)
        modalRef.current?.setVisible(true)
        Animated.spring(anim, {
          toValue: 1,
          stiffness: 380,
          damping: 28,
          mass: 0.72,
          useNativeDriver: true,
        }).start()
      } else {
        modalRef.current?.setVisible(false)
      }
    },
  }))

  const closeBtnComponent = useMemo(() => {
    return closeBtn
      ? (
        <SpringPressable
          scaleTo={0.9}
          contentStyle={[
            styles.closeBtn,
            { backgroundColor: theme.isDark ? 'rgba(255,255,255,0.11)' : 'rgba(118,118,128,0.12)' },
          ]}
          onPress={() => modalRef.current?.setVisible(false)}
        >
          <MaterialIcons name="close" color={theme['c-font']} size={18} />
        </SpringPressable>
        )
      : null
  }, [closeBtn, theme])

  return (
    <Modal onHide={onHide} keyHide={keyHide} bgHide={bgHide} bgColor="rgba(12,14,24,0.42)" ref={modalRef}>
      <View style={{ ...styles.centeredView, paddingBottom: keyboardShown ? keyboardHeight : 0 }}>
        <Animated.View
          style={[
            styles.modalView,
            {
              height,
              backgroundColor: theme.isDark ? '#1d1e25f4' : '#f9fafcf4',
              borderColor: theme.isDark ? 'rgba(255,255,255,0.16)' : 'rgba(255,255,255,0.88)',
              opacity: anim.interpolate({ inputRange: [0, 0.4, 1], outputRange: [0, 1, 1] }),
              transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
            },
          ]}
          onStartShouldSetResponder={() => true}
        >
          <Glass radius={26} variant="sheet" />
          {(!!title || closeBtn) && (
            <View style={styles.header}>
              <Text style={styles.title} size={18} numberOfLines={1}>{title}</Text>
              {closeBtnComponent}
            </View>
          )}
          {children}
        </Animated.View>
      </View>
    </Modal>
  )
})
