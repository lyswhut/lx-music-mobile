import { memo, useCallback, useRef, useState } from 'react'
import { ActivityIndicator, findNodeHandle, Platform, ScrollView, StyleSheet, View } from 'react-native'
import RNFS from 'react-native-fs'
import MaterialIcons from 'react-native-vector-icons/MaterialIcons'
import { useI18n } from '@/lang'
import { coverUrl } from '@/utils/cover'
import { captureViewPoster, shareText } from '@/utils/nativeModules/utils'
import { clipboardWriteText, requestStoragePermission, toast } from '@/utils/tools'
import { useGlassColors } from './Glass'
import GlassSheet from './GlassSheet'
import Image from './Image'
import SpringPressable from './SpringPressable'
import Text from './Text'

export interface LyricPosterData {
  kind: 'lyric'
  title: string
  singer: string
  pic?: string | null
  lines: string[]
}

export interface StatsPosterData {
  kind: 'stats'
  rangeLabel: string
  totalTime: string
  trackCount: number
  topArtist?: string
  topTracks: Array<{ name: string, singer: string, detail: string }>
  pic?: string | null
}

export type SharePosterData = LyricPosterData | StatsPosterData

const brand = '云商音乐 · YunTone'
const today = () => {
  const date = new Date()
  return [date.getFullYear(), date.getMonth() + 1, date.getDate()].map(n => String(n).padStart(2, '0')).join('.')
}

const Stats = ({ data }: { data: StatsPosterData }) => {
  const t = useI18n()
  const { theme, divider } = useGlassColors()
  const secondary = theme['c-700']
  return (
    <View style={styles.report}>
      <View style={styles.row}>
        <View style={styles.info} accessible>
          <Text size={12} color={secondary}>{t('stats_poster_total')}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit size={25} style={styles.bold}>{data.totalTime}</Text>
        </View>
        <View accessible>
          <Text size={12} color={secondary}>{t('stats_poster_tracks')}</Text>
          <Text numberOfLines={1} adjustsFontSizeToFit size={25} style={styles.bold}>{data.trackCount}</Text>
        </View>
      </View>
      {!!data.topArtist && (
        <View style={[styles.row, styles.artist, { borderColor: divider }]} accessible>
          <Text size={13} color={secondary}>{t('stats_poster_top_artist')}</Text>
          <Text numberOfLines={1} size={15} style={[styles.bold, styles.artistName]}>{data.topArtist}</Text>
        </View>
      )}
      {data.topTracks.map((track, index) => (
        <View key={index} style={styles.row} accessible>
          <Text size={13} color={theme['c-primary-dark-500']} style={styles.bold}>{String(index + 1).padStart(2, '0')}</Text>
          <View style={styles.info}>
            <Text size={15} numberOfLines={1} style={styles.bold}>{track.name}</Text>
            <Text size={12} numberOfLines={1} color={secondary}>{track.singer}</Text>
          </View>
          <Text size={12} style={styles.numbers} color={secondary}>{track.detail}</Text>
        </View>
      ))}
    </View>
  )
}

const PosterSheet = ({ data, onClose }: { data: SharePosterData, onClose: () => void }) => {
  const t = useI18n()
  const { theme, accent, divider, surface, primaryText } = useGlassColors()
  const posterRef = useRef<View>(null)
  const [date] = useState(today)
  const [pending, setPending] = useState<'save' | 'share'>()
  const pic = coverUrl(data.pic, 480)
  const [loaded, setLoaded] = useState<string | null>()
  const ready = useCallback(() => { setLoaded(pic) }, [pic])
  const disabled = !!pending || (!!pic && loaded != pic)
  const title = data.kind == 'lyric' ? data.title : t('stats_poster_subtitle')
  const subtitle = data.kind == 'lyric' ? data.singer : data.rangeLabel
  const secondary = theme['c-700']

  const capture = async(share: boolean) => {
    setPending(share ? 'share' : 'save')
    try {
      const tag = findNodeHandle(posterRef.current)
      const uri = tag == null ? null : await captureViewPoster(tag, title, share)
      if (uri) {
        // Before MediaStore on Android 10, the native capture returns a private cache file.
        if (Platform.OS == 'android' && Platform.Version < 29 && uri.startsWith('file://' + RNFS.CachesDirectoryPath + '/')) {
          if (share) return
          if (!await requestStoragePermission()) {
            toast(t('poster_failed'))
            return
          }
          const source = decodeURIComponent(uri.slice('file://'.length))
          const directory = RNFS.PicturesDirectoryPath + '/云商音乐'
          const target = directory + source.slice(source.lastIndexOf('/'))
          await RNFS.mkdir(directory)
          await RNFS.copyFile(source, target)
          await RNFS.scanFile(target)
        }
        toast(t('poster_saved'))
        return
      }
      const lines = data.kind == 'lyric' ? data.lines : [
        t('stats_poster_total') + ' · ' + data.totalTime,
        t('stats_poster_tracks') + ' · ' + data.trackCount,
        ...(data.topArtist ? [t('stats_poster_top_artist') + ' · ' + data.topArtist] : []),
        ...data.topTracks.map(track => [track.name, track.singer, track.detail].join(' · ')),
      ]
      const text = [title, subtitle, '', ...lines, '', brand + ' · ' + date].join('\n')
      if (share) await shareText(t('poster_share'), title, text)
      else {
        clipboardWriteText(text)
        toast(t('copy_name_tip'))
      }
    } catch {
      toast(t('poster_failed'))
    } finally {
      setPending(undefined)
    }
  }

  return (
    <GlassSheet title={t(data.kind == 'lyric' ? 'lyric_poster_action' : 'stats_share_card')} onClose={onClose}>
      <ScrollView style={styles.scroll} contentContainerStyle={styles.preview}>
        <View style={styles.clip}>
          <View ref={posterRef} collapsable={false} style={[styles.poster, { backgroundColor: theme.isDark ? '#19191e' : '#fffdfb' }]}>
            <View style={[styles.halo, { backgroundColor: accent }]} />
            <View style={[styles.orbit, { borderColor: accent }]} />
            <View style={styles.row} accessible>
              <Image key={pic} url={pic} style={styles.cover} fadeDuration={0} onLoad={ready} onError={ready} />
              <View style={styles.info}>
                <Text size={18} numberOfLines={2} style={styles.bold}>{title}</Text>
                <Text size={14} numberOfLines={2} style={styles.numbers} color={secondary}>{subtitle}</Text>
              </View>
            </View>
            {data.kind == 'lyric'
              ? <View style={styles.lyrics}>
                  <View style={[styles.mark, { backgroundColor: accent }]} />
                  {data.lines.map((line, index) => (
                    <Text key={index} size={21} style={styles.line}>{line}</Text>
                  ))}
                </View>
              : <Stats data={data} />}
            <View style={[styles.row, styles.footer, { borderTopColor: divider }]}>
              <Text size={13} style={styles.bold}>{brand}</Text>
              <Text size={12} style={styles.numbers} color={secondary}>{date}</Text>
            </View>
          </View>
        </View>
      </ScrollView>
      <View style={[styles.row, styles.buttons]}>
        {(['save', 'share'] as const).map(action => {
          const share = action == 'share'
          const label = t(share ? 'poster_share' : 'poster_save')
          const color = share ? primaryText : theme['c-font']
          return (
            <SpringPressable key={action} accessibilityRole="button" accessibilityLabel={label}
              disabled={disabled} accessibilityState={{ disabled, busy: pending == action }}
              style={[styles.button, disabled && styles.disabled]}
              contentStyle={[styles.action, { backgroundColor: share ? theme['c-primary-dark-500'] : surface }]}
              onPress={() => { void capture(share) }}>
              {pending == action
                ? <ActivityIndicator color={color} size="small" />
                : <MaterialIcons name={share ? 'share' : 'file-download'} color={color} size={20} />}
              <Text numberOfLines={2} adjustsFontSizeToFit size={15} style={styles.buttonText} color={color}>{label}</Text>
            </SpringPressable>
          )
        })}
      </View>
    </GlassSheet>
  )
}

export default memo(({ visible, data, onClose }: {
  visible: boolean
  data: SharePosterData | null
  onClose: () => void
}) => visible && data ? <PosterSheet data={data} onClose={onClose} /> : null)

const styles = StyleSheet.create({
  scroll: { flexShrink: 1 },
  preview: { paddingHorizontal: 16, paddingTop: 4 },
  clip: { borderRadius: 18, overflow: 'hidden' },
  poster: { padding: 22, gap: 26, overflow: 'hidden' },
  halo: { position: 'absolute', top: -128, right: -68, width: 256, height: 256, borderRadius: 128, opacity: 0.085 },
  orbit: { position: 'absolute', top: -152, right: -92, width: 304, height: 304, borderRadius: 152, borderWidth: StyleSheet.hairlineWidth, opacity: 0.22 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'center', justifyContent: 'space-between' },
  info: { flex: 1, gap: 3 },
  cover: { width: 58, height: 58, borderRadius: 12 },
  lyrics: { gap: 12, paddingVertical: 14, minHeight: 144, justifyContent: 'center' },
  mark: { width: 26, height: 3, borderRadius: 2, marginBottom: 6 },
  line: { fontWeight: '600', letterSpacing: 0.35, fontVariant: ['tabular-nums'] },
  report: { gap: 16 },
  artist: { borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, paddingVertical: 12 },
  artistName: { flexShrink: 1 },
  numbers: { fontVariant: ['tabular-nums'] },
  bold: { fontWeight: '700', fontVariant: ['tabular-nums'] },
  footer: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: 16 },
  buttons: { paddingHorizontal: 16, paddingTop: 14, paddingBottom: 18 },
  button: { flex: 1 },
  disabled: { opacity: 0.58 },
  action: { flexDirection: 'row', minHeight: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center', gap: 6, paddingHorizontal: 10 },
  buttonText: { fontWeight: '600', flexShrink: 1, textAlign: 'center' },
})
