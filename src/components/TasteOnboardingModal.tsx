import { memo, useEffect, useRef, useState } from 'react'
import { ScrollView, StyleSheet, View } from 'react-native'
import Glass, { useGlassColors } from '@/components/common/Glass'
import GlassSheet, { type GlassSheetType } from '@/components/common/GlassSheet'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { getListMusics } from '@/core/list'
import { saveTasteSeed, STARTER_ARTISTS, STARTER_GENRES, type TasteSeed } from '@/core/music/tasteOnboarding'
import { useListening } from '@/core/player/listening'
import { useRecentTracks } from '@/core/player/recent'
import { useI18n } from '@/lang'
import { getData, removeData } from '@/plugins/storage'
import { useComponentIds, useNavActiveId } from '@/store/common/hook'
import { useSettingValue } from '@/store/setting/hook'
import { log } from '@/utils/log'
import { toast } from '@/utils/tools'

const groups = [
  { key: 'artists', title: 'onboarding_artists', options: STARTER_ARTISTS },
  { key: 'genres', title: 'onboarding_genres', options: STARTER_GENRES },
] as const

const complete = () => { updateSetting({ 'onboarding.tasteCompleted': true }) }

const TastePicker = () => {
  const t = useI18n()
  const { theme, accent, primaryText, divider, radii } = useGlassColors()
  const sheet = useRef<GlassSheetType>(null)
  const [seed, setSeed] = useState<TasteSeed>({ artists: [], genres: [] })
  const [saving, setSaving] = useState(false)
  const count = seed.artists.length + seed.genres.length
  const disabled = saving || count < 3

  const submit = async() => {
    setSaving(true)
    try {
      await saveTasteSeed(seed)
      await removeData('home.daily.mix')
    } catch (error) {
      log.error('Failed to save music preferences', error)
      toast(t('metadata_edit_modal_failed'))
      setSaving(false)
      return
    }
    complete()
    global.app_event.refreshHome()
  }

  return (
    <GlassSheet ref={sheet} title={t('onboarding_title')} onClose={complete}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        <Text size={14} color={theme['c-750']}>{t('onboarding_subtitle')}</Text>
        {groups.map(({ key, title, options }) => (
          <View key={key} style={styles.group}>
            <Text accessibilityRole="header" size={16} style={styles.label}>{t(title)}</Text>
            <View style={styles.choices}>
              {options.map(label => {
                const selected = seed[key].includes(label)
                const locked = saving || (!selected && count == 5)
                return (
                  <SpringPressable key={label} accessibilityRole="checkbox" accessibilityLabel={label}
                    accessibilityState={{ checked: selected, disabled: locked }} disabled={locked}
                    style={locked && styles.dim}
                    contentStyle={[styles.chip, { borderRadius: radii.pill }, selected && { backgroundColor: accent }]}
                    onPress={() => {
                      const next = selected ? seed[key].filter(item => item != label) : [...seed[key], label]
                      setSeed({ ...seed, [key]: next })
                    }}>
                    {!selected && <Glass variant="chip" radius={radii.pill} />}
                    <Text size={14} color={selected ? primaryText : theme['c-font']}>{label}</Text>
                  </SpringPressable>
                )
              })}
            </View>
          </View>
        ))}
      </ScrollView>
      <View style={[styles.footer, { borderColor: divider }]}>
        <SpringPressable accessibilityRole="button" disabled={saving} contentStyle={styles.action} onPress={() => { sheet.current?.dismiss() }}>
          <Text color={theme['c-750']}>{t('onboarding_skip')}</Text>
        </SpringPressable>
        <SpringPressable accessibilityRole="button" accessibilityState={{ disabled, busy: saving }}
          accessibilityLiveRegion="polite" disabled={disabled} style={[styles.submit, disabled && styles.dim]}
          contentStyle={[styles.action, { backgroundColor: accent }]} onPress={submit}>
          <Text style={styles.label} color={primaryText}>{t('onboarding_done', { count })}</Text>
        </SpringPressable>
      </View>
    </GlassSheet>
  )
}

const FirstVisit = () => {
  const history = useListening()
  const recent = useRecentTracks()
  const page = useNavActiveId()
  const screens = useComponentIds()
  const [show, setShow] = useState(false)
  const ready = page == 'nav_today' && !!screens.home && Object.keys(screens).length == 1 && !history.length && !recent.length

  useEffect(() => {
    if (!ready) return
    let active = true
    const timer = setTimeout(() => {
      // Recent tracks hydrate in the background. An empty initial snapshot alone is inconclusive.
      void Promise.all([getListMusics(LIST_IDS.LOVE), getData<LX.Music.MusicInfo[]>('home.recent.tracks')]).then(([favorites, saved]) => {
        if (active && !favorites.length && (saved == null || saved.length == 0)) setShow(true)
      }, error => { log.error('Unable to check first launch music history', error) })
    }, 800)
    return () => {
      active = false
      clearTimeout(timer)
    }
  }, [ready])

  return ready && show ? <TastePicker /> : null
}

export default memo(() => {
  const completed = useSettingValue('onboarding.tasteCompleted')
  const agreed = useSettingValue('common.isAgreePact')
  return !completed && agreed ? <FirstVisit /> : null
})

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  content: { paddingHorizontal: 20, paddingBottom: 18, gap: 20 },
  group: { gap: 10 },
  label: { fontWeight: '600' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 15, paddingVertical: 8 },
  dim: { opacity: 0.45 },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', padding: 14, gap: 8 },
  action: { minHeight: 48, paddingHorizontal: 14, paddingVertical: 10, alignItems: 'center', justifyContent: 'center', borderRadius: 24 },
  submit: { flex: 1 },
})
