import { useCallback, useEffect, useMemo, useState } from 'react'
import { Animated, FlatList, Image as RNImage, StyleSheet, useAnimatedValue, View } from 'react-native'
import { cardFadeImage, genresImage } from '@/resources/images'
import { useDockInset } from '@/components/BottomDock'
import FavoriteButton from '@/components/FavoriteButton'
import AppIcon from '@/components/common/AppIcon'
import Glass, { Backdrop, useGlassColors } from '@/components/common/Glass'
import HorizontalRail from '@/components/common/HorizontalRail'
import Image, { defaultHeaders } from '@/components/common/Image'
import PlayingIndicator from '@/components/common/PlayingIndicator'
import { Skeleton } from '@/components/common/Skeleton'
import SpringPressable from '@/components/common/SpringPressable'
import Text from '@/components/common/Text'
import { LIST_IDS, MUSIC_TOGGLE_MODE } from '@/config/constant'
import { updateSetting } from '@/core/common'
import { useListening } from '@/core/player/listening'
import { artists, entryTracks, normalize, searchCatalog, type Entry } from '@/core/search/catalog'
import { useI18n } from '@/lang'
import { navigations } from '@/navigation'
import { type ArtistAlbumRouteParams } from '@/screens/ArtistAlbum'
import { useStatusbarHeight } from '@/store/common/hook'
import { useIsPlay, usePlayerMusicInfo } from '@/store/player/hook'
import { TYPOGRAPHY } from '@/theme/typography'
import { deduplicationList, getRandom, toNewMusicInfo } from '@/utils'
import { coverUrl } from '@/utils/cover'
import { getListMusicSync } from '@/utils/listManage'
import kgAlbum from '@/utils/musicSdk/kg/album'
import kwAlbum from '@/utils/musicSdk/kw/album'
import mgAlbum from '@/utils/musicSdk/mg/album'
import txSearch from '@/utils/musicSdk/tx/musicSearch'
import { signRequest } from '@/utils/musicSdk/tx/utils'
import { playCollection } from '../TrackCollection'
import { peekTrack, useLibraryTracks } from './UnifiedResults'

type Track = LX.Music.MusicInfo
type Provider = 'tx' | 'wy'
const TOP_TRACKS = 5

interface Props {
  componentId: string
  params: ArtistAlbumRouteParams
  onBack: () => void
}

const withCatalog = async<T,>(preferred: LX.OnlineSource | undefined, request: (source: Provider) => Promise<T>) => {
  const first = preferred == 'wy' ? 'wy' : 'tx'
  return request(first).catch(async() => request(first == 'wy' ? 'tx' : 'wy'))
}

// The SDK's albumTracks always starts at offset zero. Count rows before filtering unplayable tracks.
const qqAlbumTracks = async(albumMid: string) => {
  const tracks = new Map<string, Track>()
  const limit = 100
  for (let begin = 0; ; begin += limit) {
    const { body }: { body: unknown } = await signRequest({
      comm: { ct: 19, cv: 1859, uin: '0' },
      req: {
        module: 'music.musichallAlbum.AlbumSongList',
        method: 'GetAlbumSongList',
        param: { albumMid, begin, num: limit, order: 2 },
      },
    }, 4500)
    const req = (body as { req?: { code: number, data?: { songList?: Array<{ songInfo: unknown }> } } })?.req
    const rows = req?.data?.songList
    if (req?.code !== 0 || !Array.isArray(rows)) throw new Error('QQ Music album unavailable')
    const previousSize = tracks.size
    const songs: unknown[] = txSearch.handleResult(rows.map(row => row.songInfo).filter(Boolean))
    for (const song of songs.map(toNewMusicInfo)) tracks.set(song.id, song)
    if (rows.length < limit) return [...tracks.values()]
    if (tracks.size == previousSize) throw new Error('QQ Music album page did not advance')
  }
}

const albumTracks = async(entry: Extract<Entry, { type: 'album' }>) => {
  const { id, source } = entry
  if (source == 'tx') return qqAlbumTracks(id)
  if (source == 'wy') return (await entryTracks(entry, [])).tracks
  const getPage = async(page: number): Promise<{ list: unknown[], limit: number, total: number }> => source == 'kw' ? kwAlbum.getAlbumListDetail(id, page)
    : source == 'kg' ? kgAlbum.getAlbumDetail(id, page) : mgAlbum.getAlbumDetail(id, page)
  const first = await getPage(1)
  const tracks = first.list.map(toNewMusicInfo)
  // Migu reports the total as its limit, even when the first page is shorter.
  const pageSize = source == 'mg' ? tracks.length : first.limit
  const pages = pageSize ? Math.ceil(first.total / pageSize) : 1
  for (let page = 2; page <= pages; page++) {
    const next = await getPage(page)
    if (!next.list.length) break
    tracks.push(...next.list.map(toNewMusicInfo))
  }
  return deduplicationList(tracks)
}

const loadDetail = async({ kind, name, id, img, source, author = '' }: ArtistAlbumRouteParams) => {
  if (kind == 'album' && id && source) {
    const entry = { type: kind, name, id, img, source, author } as const
    return { entry, tracks: await albumTracks(entry) }
  }
  return withCatalog(source, async provider => {
    const knownArtist = kind == 'artist' && provider == source && id
    let entry: Entry
    if (knownArtist) {
      entry = { type: 'artist', name, source: provider, id, img, author }
    } else {
      const { list } = await searchCatalog(provider, name, kind, 1)
      const match = list.find(item => normalize(item.name) == normalize(name) &&
        (kind == 'artist' || !author || normalize(item.author) == normalize(author)))
      if (!match && kind == 'album') throw new Error('Album not found')
      entry = match ?? { type: 'artist', name, source: provider, author }
    }
    const tracks = entry.type == 'album' ? await albumTracks(entry) : (await entryTracks(entry, [])).tracks
    return { entry, tracks }
  })
}

const useSection = <T,>(load: () => Promise<T>) => {
  const [data, setData] = useState<T>()
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    if (failed) return
    let active = true
    void load().then(result => {
      if (active) setData(result)
    }, () => {
      if (active) setFailed(true)
    })
    return () => { active = false }
  }, [load, failed])
  return { data, failed, retry: () => { setFailed(false) } }
}

const Feedback = ({ failed, retry, empty }: { failed: boolean, retry: () => void, empty: boolean }) => {
  const t = useI18n()
  const { theme, accent } = useGlassColors()
  if (failed) {
    return (
      <SpringPressable accessibilityRole="button" contentStyle={styles.feedback} onPress={retry}>
        <AppIcon name="refresh" color={accent} size={18} />
        <Text color={accent}>{t('list_error')}</Text>
      </SpringPressable>
    )
  }
  if (empty) return <Text color={theme['c-650']} style={styles.empty}>{t('search_empty')}</Text>
  return (
    <View style={styles.skeleton}>
      <Skeleton style={styles.line} />
      <Skeleton style={[styles.line, { width: '76%' }]} />
      <Skeleton style={[styles.line, { width: '56%' }]} />
    </View>
  )
}

const ArtistLibrary = ({ name }: { name: string }) => {
  const t = useI18n()
  const { theme, accent, cardBg, radii } = useGlassColors()
  const history = useListening()
  const { saved } = useLibraryTracks()
  const { tracks, loved, plays, favorites } = useMemo(() => {
    const term = normalize(name)
    const matches = (song: Track) => artists(song).some(artist => normalize(artist) == term)
    const heard = history.filter(record => matches(record.song)).sort((a, b) => b.count - a.count)
    const collected = saved.filter(matches)
    return {
      tracks: deduplicationList([...collected, ...heard.map(record => record.song)]),
      loved: collected.length,
      plays: heard.reduce((sum, record) => sum + record.count, 0),
      favorites: getListMusicSync(LIST_IDS.LOVE).filter(matches),
    }
  }, [name, history, saved])

  return (
    <View style={[styles.mine, { backgroundColor: cardBg, borderRadius: radii.card }]}>
      <Text accessibilityRole="header" style={TYPOGRAPHY.headline}>{t('artist_my_tracks')}</Text>
      <Text size={14} color={theme['c-650']}>{t('artist_my_summary', { loved, plays })}</Text>
      {!!favorites.length && (
        <SpringPressable accessibilityRole="button" contentStyle={styles.playMine}
          onPress={() => { playCollection('artist_love__' + name, favorites, 0, name) }}>
          <AppIcon name="play" filled color={accent} size={16} />
          <Text color={accent} style={styles.bold}>{[t('play'), t('list_name_love')].join(global.i18n.locale == 'en_us' ? ' ' : '')}</Text>
        </SpringPressable>
      )}
      {!!tracks.length && (
        <FlatList horizontal showsHorizontalScrollIndicator={false} data={tracks} keyExtractor={song => song.id}
          renderItem={({ item, index }) => {
            const play = () => { playCollection('artist_mine__' + name, tracks, index, name) }
            return (
              <SpringPressable accessibilityRole="button" contentStyle={styles.mineTrack}
                onPress={play} onLongPress={() => { peekTrack(item, play, 'artist') }}>
                <Image url={coverUrl(item.meta.picUrl, 220)} style={styles.thumb} />
                <View style={styles.fill}>
                  <Text numberOfLines={1} style={styles.bold}>{item.name}</Text>
                  <Text size={13} numberOfLines={1} color={theme['c-650']}>{item.singer}</Text>
                </View>
              </SpringPressable>
            )
          }} />
      )}
    </View>
  )
}

const ArtistAlbums = ({ componentId, params: { name, source } }: Omit<Props, 'onBack'>) => {
  const t = useI18n()
  const load = useCallback(async() => withCatalog(source, async provider => {
    const { list } = await searchCatalog(provider, name, 'album', 1)
    const term = normalize(name)
    return list.filter(album => normalize(album.author) == term ||
      album.author.split(/[、/&,，]/).some(artist => normalize(artist) == term))
  }), [source, name])
  const { data, failed, retry } = useSection(load)
  return (
    <View>
      <Text accessibilityRole="header" style={styles.section}>{t('artist_albums')}</Text>
      {data?.length
        ? <HorizontalRail contentContainerStyle={styles.albums}>
            {data.map(album => (
              <SpringPressable key={album.source + album.id} accessibilityRole="button" contentStyle={styles.album}
                onPress={() => {
                  navigations.pushArtistAlbumScreen(componentId, {
                    kind: 'album', source: album.source, id: album.id, name: album.name, author: album.author, img: album.img,
                  })
                }}>
                <Image url={coverUrl(album.img, 480)} style={styles.albumArt} />
                <Text numberOfLines={2} size={14} style={styles.bold}>{album.name}</Text>
              </SpringPressable>
            ))}
          </HorizontalRail>
        : <Feedback failed={failed} retry={retry} empty={!!data} />}
    </View>
  )
}

export default ({ componentId, params, onBack }: Props) => {
  const { kind, name } = params
  const artist = kind == 'artist'
  const t = useI18n()
  const { theme, accent, primaryText, surface, divider, radii } = useGlassColors()
  const inset = useDockInset()
  const status = useStatusbarHeight()
  const current = usePlayerMusicInfo()
  const playing = useIsPlay()
  const scroll = useAnimatedValue(0)
  const [expanded, setExpanded] = useState(false)
  const load = useCallback(async() => loadDetail(params), [params])
  const { data, failed, retry } = useSection(load)
  const tracks = data?.tracks ?? []
  const entry = data?.entry
  const author = [params.author, entry?.author, tracks[0]?.singer].find(Boolean)
  const art = coverUrl([params.img, entry?.img, artist ? undefined : tracks[0]?.meta.picUrl].find(Boolean), 480)
  const edge = artist ? 176 : 220
  const radius = artist ? edge / 2 : radii.card
  const opacity = scroll.interpolate({ inputRange: [edge, edge + 48], outputRange: [0, 1], extrapolate: 'clamp' })
  const play = (index: number) => {
    playCollection(['search', entry!.source, kind, entry!.id ?? name].join('__'), tracks, index, name)
  }
  const playAll = (shuffle: boolean) => {
    updateSetting({ 'player.togglePlayMethod': shuffle ? MUSIC_TOGGLE_MODE.random : MUSIC_TOGGLE_MODE.list })
    play(shuffle ? getRandom(0, tracks.length) : 0)
  }
  const playLabel = artist
    ? global.i18n.locale == 'en_us' ? `${t('play')} ${t('artist_top_tracks')}` : t('play') + t('songlist_tag_hot')
    : t('play')

  return (
    <>
      <Backdrop style={styles.fill}>
        <Animated.FlatList data={artist && !expanded ? tracks.slice(0, TOP_TRACKS) : tracks}
          keyExtractor={song => song.id} contentContainerStyle={{ paddingBottom: inset + 18 }}
          onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scroll } } }], { useNativeDriver: true })} scrollEventThrottle={16}
          ListHeaderComponent={(
            <>
              <View style={[styles.hero, { paddingTop: status + 64 }]}>
                <View style={styles.glow} pointerEvents="none">
                  <RNImage blurRadius={34} resizeMode="cover" source={art ? { uri: art, headers: defaultHeaders } : genresImage}
                    style={[styles.art, { opacity: theme.isDark ? 0.32 : 0.22 }]} />
                  <RNImage source={cardFadeImage} resizeMode="stretch"
                    style={[styles.fade, { tintColor: theme['c-content-background'] }]} />
                </View>
                <View style={[styles.frame, { width: edge, height: edge, borderRadius: radius, backgroundColor: surface }]}>
                  {artist && !art ? <AppIcon name="artist" color={accent} size={76} /> : <Image url={art} style={[styles.art, { borderRadius: radius }]} />}
                </View>
                <Text accessibilityRole="header" numberOfLines={2} style={styles.title}>{name}</Text>
                {!artist && !!author && (
                  <View style={styles.credits}>
                    {author.split('、').map(person => (
                      <SpringPressable key={person} accessibilityRole="link" contentStyle={styles.author}
                        onPress={() => { navigations.pushArtistAlbumScreen(componentId, { kind: 'artist', name: person, source: entry?.source ?? params.source }) }}>
                        <Text numberOfLines={1} style={styles.label} color={accent}>{person}</Text>
                        <AppIcon name="chevron-right" color={accent} size={15} />
                      </SpringPressable>
                    ))}
                  </View>
                )}
                <View style={[styles.actions, !tracks.length && styles.disabled]}>
                  <SpringPressable accessibilityRole="button" disabled={!tracks.length} style={styles.fill}
                    contentStyle={[styles.action, { backgroundColor: accent }]} onPress={() => { playAll(false) }}>
                    <AppIcon name="play" filled size={19} color={primaryText} />
                    <Text color={primaryText} numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{playLabel}</Text>
                  </SpringPressable>
                  <SpringPressable accessibilityRole="button" disabled={!tracks.length} style={styles.fill}
                    contentStyle={[styles.action, { backgroundColor: accent }]} onPress={() => { playAll(true) }}>
                    <AppIcon name="shuffle" size={19} color={primaryText} />
                    <Text color={primaryText} numberOfLines={1} adjustsFontSizeToFit style={styles.label}>{t('play_shuffle')}</Text>
                  </SpringPressable>
                </View>
              </View>
              {artist && <ArtistLibrary name={name} />}
              <View style={styles.sectionHeading}>
                <Text accessibilityRole="header" style={TYPOGRAPHY.title}>{t(artist ? 'artist_top_tracks' : 'search_type_music')}</Text>
                {artist && tracks.length > TOP_TRACKS && (
                  <SpringPressable accessibilityRole="button" accessibilityState={{ expanded }} contentStyle={styles.toggle}
                    onPress={() => { setExpanded(value => !value) }}>
                    <Text size={14} color={accent}>{t(expanded ? 'library_less' : 'home_all')}</Text>
                    <AppIcon name={expanded ? 'chevron-up' : 'chevron-down'} color={accent} size={16} />
                  </SpringPressable>
                )}
              </View>
            </>
          )}
          ListEmptyComponent={<Feedback failed={failed} retry={retry} empty={!!data} />}
          ListFooterComponent={artist ? <ArtistAlbums componentId={componentId} params={params} /> : null}
          renderItem={({ item, index }) => {
            const selected = current.id == item.id
            const start = () => { play(index) }
            return (
              <View style={[styles.row, { borderBottomColor: divider }]}>
                <SpringPressable accessibilityRole="button" style={styles.fill} contentStyle={styles.song}
                  onPress={start} onLongPress={() => { peekTrack(item, start, kind) }}>
                  <View style={styles.position}>
                    {selected ? <PlayingIndicator playing={playing} color={accent} />
                      : <Text style={styles.number} color={theme['c-650']}>{index + 1}</Text>}
                  </View>
                  {artist && <Image url={coverUrl(item.meta.picUrl, 220)} style={styles.thumb} />}
                  <View style={styles.fill}>
                    <Text size={16} numberOfLines={1} color={selected ? accent : theme['c-font']} style={styles.bold}>{item.name}</Text>
                    <Text size={13} numberOfLines={1} color={theme['c-650']}>{item.singer}</Text>
                  </View>
                  {!!item.interval && <Text size={13} style={styles.number} color={theme['c-650']}>{item.interval}</Text>}
                </SpringPressable>
                <FavoriteButton song={item} />
              </View>
            )
          }} />
      </Backdrop>
      <Animated.View pointerEvents="none" style={[styles.bar, { paddingTop: status, height: status + 60, opacity }]}>
        <Glass live variant="bar" radius={0} />
        <Text numberOfLines={1} style={TYPOGRAPHY.headline}>{name}</Text>
      </Animated.View>
      <SpringPressable style={[styles.backWrap, { top: status + 8 }]} contentStyle={styles.back}
        accessibilityRole="button" accessibilityLabel={t('back')} onPress={onBack}>
        <Glass live variant="chip" radius={22} />
        <AppIcon name="back" size={24} />
      </SpringPressable>
    </>
  )
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  bold: { fontWeight: '600' },
  hero: { alignItems: 'center', paddingHorizontal: 20, paddingBottom: 18 },
  glow: { ...StyleSheet.absoluteFillObject, overflow: 'hidden' },
  art: { width: '100%', height: '100%' },
  fade: { position: 'absolute', bottom: 0, width: '100%', height: '58%' },
  frame: { alignItems: 'center', justifyContent: 'center', elevation: 9, shadowColor: '#181421', shadowOpacity: 0.22, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } },
  title: { ...TYPOGRAPHY.largeTitle, marginTop: 18, textAlign: 'center' },
  credits: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: 10 },
  author: { flexDirection: 'row', alignItems: 'center', minHeight: 38 },
  actions: { flexDirection: 'row', gap: 12, width: '100%', maxWidth: 480, marginTop: 14 },
  disabled: { opacity: 0.45 },
  action: { flexDirection: 'row', gap: 6, minHeight: 46, borderRadius: 23, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' },
  label: { fontWeight: '600', flexShrink: 1 },
  mine: { marginHorizontal: 20, padding: 16, gap: 5 },
  playMine: { flexDirection: 'row', alignItems: 'center', minHeight: 38, gap: 5 },
  mineTrack: { flexDirection: 'row', alignItems: 'center', gap: 10, width: 212, paddingRight: 16, paddingVertical: 5 },
  thumb: { width: 44, height: 44, borderRadius: 9 },
  section: { ...TYPOGRAPHY.title, marginHorizontal: 20, marginTop: 20, marginBottom: 10 },
  sectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: 20, marginTop: 12, minHeight: 44 },
  toggle: { flexDirection: 'row', gap: 4, alignItems: 'center', minHeight: 44 },
  albums: { gap: 14, paddingHorizontal: 20 },
  album: { width: 128, gap: 7 },
  albumArt: { width: 128, height: 128, borderRadius: 13 },
  row: { flexDirection: 'row', alignItems: 'center', marginLeft: 16, marginRight: 10, borderBottomWidth: StyleSheet.hairlineWidth },
  song: { flexDirection: 'row', alignItems: 'center', minHeight: 64, gap: 10 },
  position: { width: 28, alignItems: 'center' },
  number: { fontVariant: [...TYPOGRAPHY.tabularNums.fontVariant] },
  feedback: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, padding: 20 },
  empty: { textAlign: 'center', padding: 20 },
  skeleton: { gap: 16, marginHorizontal: 20, paddingVertical: 8 },
  line: { height: 22 },
  bar: { position: 'absolute', left: 0, right: 0, top: 0, paddingHorizontal: 68, alignItems: 'center', justifyContent: 'center' },
  backWrap: { position: 'absolute', left: 16 },
  back: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' },
})
