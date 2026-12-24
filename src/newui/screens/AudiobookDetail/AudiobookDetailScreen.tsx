import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  BackHandler,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native'
import { Navigation } from 'react-native-navigation'

import { FixedWindowList, type FixedWindowListHandle } from '@/newui/components/FixedWindowList/FixedWindowList'

import { LIST_IDS } from '@/config/constant'
import { setTempList } from '@/core/list'
import { playList } from '@/core/player/player'
import playerState from '@/store/player/state'
import {
  AUDIOBOOK_ID_PREFIX,
  audiobookListId,
  chaptersToSongs,
  fetchAlbum,
  fetchChapters,
  saveAudiobookProgress,
  songToChapterRef,
  toggleFavorite,
  type TyAlbum,
} from '@/core/audiobook'
import { formatPlayCount } from '@/utils'

import {
  CoverWash,
  EmptyTip,
  FoldToggle,
  GhostButton,
  NewUiToastHost,
  PagingEnd,
  PagingStatus,
  pickArtPalette,
  PlActions,
  PlTop,
  Section,
  SongRow,
} from '@/newui/components'
// 头部大封面组件与歌单详情共用同一件（屏局部件，未进 components 桶口，直连源文件）
import { PlaylistHero } from '../SonglistDetail/PlaylistHero'
import {
  NEW_UI_ABK_LABELS,
  NEW_UI_ABK_LOAD_TIMEOUT_MS,
  NEW_UI_AUDIOBOOK_EMPTY,
  NEW_UI_AUDIOBOOK_STATUS,
  NEW_UI_PAGING_END_TEXT,
  audiobookStatusLabel,
} from '@/newui/const'
import {
  useAudiobookProgress,
  useAudiobookShelf,
  useLayerAppeared,
  useNewUiSystemBar,
  useNowPlaying,
  useSafeArea,
  useWideLayout,
} from '@/newui/hooks'
import { PL_LAYER, SONG_ROW, Z_LAYER, useTheme } from '@/newui/theme'
import { showNewUiToast, toSongDisplay, withTimeout } from '@/newui/utils'

export interface AudiobookDetailScreenProps {
  componentId: string
  /** 列表页带过来的先行信息（RNN passProps 必须可序列化）；详情与章节由屏内入场后补全 */
  album: { id: number | string; title: string; cover_url?: string }
}

/** 章节取数状态 */
type LoadStatus = 'loading' | 'ready' | 'error'

/** 定高行几何：行高与歌单详情同一算式（paddingY×2 + 封面 + 上下各 1px 透明描边），行距 listGap */
const ROW_HEIGHT = SONG_ROW.paddingY * 2 + SONG_ROW.artSize + 2
const ROW_GAP = SONG_ROW.listGap

/** mm:ss / h:mm:ss → 秒：续播只需要章节总长近似值，从曲目 interval 反解一次即可 */
const intervalToSeconds = (interval: string): number => {
  const parts = interval.split(':').map(Number)
  if (!parts.length || parts.some(n => !Number.isInteger(n))) return 0
  return parts.reduce((acc, n) => acc * 60 + n, 0)
}

/**
 * 听书专辑详情层：全屏右推，结构与歌单详情同构（整层单滚动容器，顶排 + hero + 简介 + 操作排进列表头部）。
 * 数据走 core/audiobook：进入即 fetchAlbum + fetchChapters 补全 hero，章节一次性全量映射成
 * 伪音源曲目（source='tingyou'），入队方式与歌单详情一致——setTempList + playList(TEMP, index)，
 * 播放页 / Minibar / 通知栏 / 上下曲全部复用主播放器栈。
 * 性能口径：转场期（componentDidAppear 前）不挂章节列表；列表定高虚拟化（getItemLayout），
 * 首批 12 行、每批 4 行、窗口 8 屏，长书数千章也不卡入场转场。
 */
export const AudiobookDetailScreen = ({
  componentId,
  album,
}: AudiobookDetailScreenProps) => {
  const theme = useTheme()
  const { top, bottom } = useSafeArea()
  const { wide, layerPaddingX } = useWideLayout()
  useNewUiSystemBar(componentId)

  // 转场期只放行头部骨架：首帧同挂数千行列表会与入场转场抢 UI 线程帧
  const opened = useLayerAppeared(componentId)
  const nowPlaying = useNowPlaying()
  // 收藏（书架）与收听进度：写入口在 core/audiobook 两个 store，这里只读快照 + 接线
  const shelf = useAudiobookShelf()
  const progress = useAudiobookProgress(album.id)

  const [albumInfo, setAlbumInfo] = useState<TyAlbum | null>(null)
  const [songs, setSongs] = useState<LX.Music.MusicInfoOnline[]>([])
  const [status, setStatus] = useState<LoadStatus>('loading')
  // 简介折叠：默认 3 行，长简介不挤占章节列表的首屏
  const [introExpanded, setIntroExpanded] = useState(false)

  const isUnmountedRef = useRef(false)
  // 代次令牌：重试 / 卸载后迟到响应整份作废（写法照 SonglistDetail）
  const reqSeqRef = useRef(0)

  // 入场定位每进页只做一次，之后滚动归用户
  const listRef = useRef<FixedWindowListHandle | null>(null)
  const locatedRef = useRef(false)
  // 行区域起点（头部累计高）与视口高：入场定位换算 scrollToOffset 用
  const rowsTopRef = useRef<number | null>(null)
  const viewportRef = useRef(0)

  // —— 收藏（书架）：顶栏心形钮的态与写入口 ——
  const favorited = useMemo(
    () => shelf.some(a => String(a.id) === String(album.id)),
    [album.id, shelf],
  )
  // 详情没取到时用 passProps 兜一份收藏快照：其余字段落空值，卡面仍够标题与封面
  const shelfFallback = useMemo(() => ({
    id: album.id,
    title: album.title,
    cover_url: album.cover_url ?? '',
    author: '',
    teller: '',
    type: '',
    count: 0,
    status: 1,
  }), [album.cover_url, album.id, album.title])
  const handleToggleFavorite = useCallback(() => {
    const added = toggleFavorite(albumInfo ?? shelfFallback)
    showNewUiToast(added ? NEW_UI_ABK_LABELS.favorited : NEW_UI_ABK_LABELS.unfavorited)
  }, [albumInfo, shelfFallback])

  const load = useCallback(() => {
    const seq = ++reqSeqRef.current
    setStatus('loading')
    // 章节是本页主数据，超时护栏罩住整个取数链；专辑详情失败不阻塞（hero 回落 passProps）
    void withTimeout(fetchChapters(album.id), NEW_UI_ABK_LOAD_TIMEOUT_MS)
      .then(async chapters => {
        const detail = await fetchAlbum(album.id).catch(() => null)
        if (seq !== reqSeqRef.current || isUnmountedRef.current) return
        const info: TyAlbum = detail ?? {
          id: Number(album.id),
          title: album.title,
          author: '',
          teller: '',
          cover_url: album.cover_url ?? '',
          cat: '',
          type: '',
          count: 0,
          status: 1,
          play_count: 0,
          intro: '',
          updated_at: 0,
        }
        setAlbumInfo(info)
        setSongs(chaptersToSongs(info, chapters))
        setStatus('ready')
      })
      .catch(() => {
        if (seq !== reqSeqRef.current || isUnmountedRef.current) return
        setStatus('error')
      })
  }, [album.cover_url, album.id, album.title])

  useEffect(() => {
    isUnmountedRef.current = false
    load()
    return () => {
      isUnmountedRef.current = true
      // 作废在途请求：卸载后的 settle 一律不落 state
      reqSeqRef.current += 1
    }
  }, [load])

  /**
   * 入队播放：与歌单详情 handlePlay 同款——整单写进临时队列再按序号起播。
   * 章节列表一次性在手，没有「先播已载、后升级全量」的中间态。
   * resumeSec > 0 走「继续收听」入口：起播后再续定位到章节内秒位。
   */
  const playAt = useCallback((index: number, resumeSec = 0) => {
    const song = songs[index]
    if (!song) return
    const chapterIdx = songToChapterRef(song)?.chapterIdx ?? index + 1
    void (async() => {
      await setTempList(audiobookListId(album.id), songs)
      await playList(LIST_IDS.TEMP, index)
      // 起播即记坐标：playList 触发的全局切歌跟随先落了一条 timeSec=0，这里按本意覆盖
      saveAudiobookProgress(album.id, chapterIdx, resumeSec)
      if (resumeSec > 0) {
        const maxTime = intervalToSeconds(song.interval ?? '')
        // 续播定位与 core/player/player.ts handleRestorePlay 同款机制：
        // app_event.setProgress 的消费者（core/init/player/playProgress.ts）先写
        // playerState.progress.nowPlayTime 再试原生 seek。此刻曲目尚未就绪、原生 seek
        // 落空也不要紧——取址完成后 setResource 会把 nowPlayTime 带进 playMusic，
        // 由 handlePlayMusic 统一 seekTo，与冷启动恢复同一条路。
        // 放进 setTimeout 是为排到 playList 内部 setProgress(0, 0) 复位之后。
        setTimeout(() => {
          global.app_event.setProgress(resumeSec, maxTime > 0 ? maxTime : undefined)
        })
      }
    })().catch((err: any) => {
      // 入队 / 起播任一环节失败都要冒泡出来：静默吞错会让「点了没反应」无从定位
      console.warn('audiobook play failed:', album.id, index, err)
      showNewUiToast(`${NEW_UI_ABK_LABELS.playFailed}：${err?.message ?? String(err)}`)
    })
  }, [album.id, songs])

  // —— 进度恢复 ——
  /** 本专辑曲目 id 前缀：nowPlaying 命中即「正在播本专辑章节」，尾段是 1-based 章号 */
  const albumIdPrefix = `${AUDIOBOOK_ID_PREFIX}${album.id}__`
  const playingChapterIdx = useMemo(() => {
    if (!nowPlaying.id.startsWith(albumIdPrefix)) return 0
    const n = Number(nowPlaying.id.slice(albumIdPrefix.length))
    return Number.isInteger(n) && n >= 1 ? n : 0
  }, [albumIdPrefix, nowPlaying.id])
  /**
   * 续播目标：有记录、本专辑没在播（在播时行高亮已指向当前章，不再给钮）、
   * 章号仍在目录内（章节数变少时旧记录自然失效）。
   */
  const resumeTarget = useMemo(() => {
    if (progress == null || playingChapterIdx > 0) return null
    const idx = progress.chapterIdx
    if (!Number.isInteger(idx) || idx < 1 || idx > songs.length) return null
    return { index: idx - 1, chapterIdx: idx, timeSec: Math.max(0, Math.floor(progress.timeSec)) }
  }, [playingChapterIdx, progress, songs.length])

  const handleResume = useCallback(() => {
    if (resumeTarget == null) return
    playAt(resumeTarget.index, resumeTarget.timeSec)
  }, [playAt, resumeTarget])

  /** 退场写秒位：此刻在放本专辑章节才记，别的专辑 / 音乐在放不动这条记录 */
  const saveCurrentProgress = useCallback(() => {
    const mInfo = playerState.playMusicInfo.musicInfo
    if (!mInfo || !mInfo.id.startsWith(albumIdPrefix)) return
    const idx = Number(mInfo.id.slice(albumIdPrefix.length))
    if (!Number.isInteger(idx) || idx < 1) return
    saveAudiobookProgress(album.id, idx, Math.max(0, Math.floor(playerState.progress.nowPlayTime)))
  }, [album.id, albumIdPrefix])

  /**
   * 退场记进度：pop 返回 / 切走先走 componentDidDisappear，卸载 cleanup 再兜一次（同值幂等）。
   * 与 useLayerAppeared 同一套 RNN 组件监听，事件注册即按 componentId 定向。
   */
  useEffect(() => {
    const subscription = Navigation.events().registerComponentListener({
      componentDidDisappear: () => { saveCurrentProgress() },
    }, componentId)
    return () => {
      subscription.remove()
      saveCurrentProgress()
    }
  }, [componentId, saveCurrentProgress])

  /**
   * 入场定位：本专辑在播滚到当前章，否则有记录滚到记录章。
   * 等章节就绪且入场转场完成（opened）才动；定高行按 rowsTop + idx×pitch 直算偏移，
   * 数千章外一步到位（FixedWindowList 的 contentSize 第一帧即准确，不存在窗口停摆）。
   */
  useEffect(() => {
    if (locatedRef.current || !opened || status !== 'ready' || !songs.length) return
    const target = playingChapterIdx > 0 ? playingChapterIdx - 1 : resumeTarget?.index ?? -1
    if (target < 0) return
    locatedRef.current = true
    const seek = (attempt: number) => {
      if (isUnmountedRef.current) return
      const base = rowsTopRef.current
      if ((base == null || viewportRef.current <= 0) && attempt < 3) {
        // 头部/视口还没量完：隔帧重试，宁可晚一拍也不按 0 偏移错定位
        setTimeout(() => { seek(attempt + 1) }, 120)
        return
      }
      const pitch = ROW_HEIGHT + ROW_GAP
      const offset = Math.max(0, (base ?? 0) + target * pitch - viewportRef.current * 0.35)
      listRef.current?.scrollToOffset({ offset, animated: false })
    }
    // 延后一拍等列表完成首帧布局
    setTimeout(() => { seek(0) }, 150)
  }, [opened, playingChapterIdx, resumeTarget, songs.length, status])

  const handlePlayAll = useCallback(() => {
    if (!songs.length) {
      showNewUiToast(NEW_UI_AUDIOBOOK_EMPTY.chaptersEmpty)
      return
    }
    playAt(0)
  }, [playAt, songs.length])

  const handleShuffle = useCallback(() => {
    if (!songs.length) {
      showNewUiToast(NEW_UI_AUDIOBOOK_EMPTY.chaptersEmpty)
      return
    }
    playAt(Math.floor(Math.random() * songs.length))
  }, [playAt, songs.length])

  const toggleIntro = useCallback(() => setIntroExpanded(v => !v), [])

  /**
   * 播放错误上浮：取址失败（app_event.error）与播放器出错（playerError）只写 statusText，
   * 那要进播放页才看得见——详情层里就成了「点了没反应」。这里把听书曲目的错误转成 toast，
   * 非听书曲目（音乐在放）不转发，避免串扰。
   */
  useEffect(() => {
    const showError = () => {
      const mInfo = playerState.playMusicInfo.musicInfo
      if (!mInfo || !mInfo.id.startsWith(AUDIOBOOK_ID_PREFIX)) return
      showNewUiToast(playerState.statusText || NEW_UI_ABK_LABELS.playbackError, 'long')
    }
    global.app_event.on('error', showError)
    global.app_event.on('playerError', showError)
    return () => {
      global.app_event.off('error', showError)
      global.app_event.off('playerError', showError)
    }
  }, [])

  /** 统一返回：硬件键与返回钮同路（RNN 默认 pop 在真机落位不稳，照 SonglistDetail 显式接管） */
  const goBack = useCallback(() => {
    void Navigation.pop(componentId)
  }, [componentId])

  useEffect(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      goBack()
      return true
    })
    return () => { subscription.remove() }
  }, [goBack])

  // —— hero 字段：passProps 先行，详情返回后补齐 ——
  const heroSub = useMemo(() => {
    if (albumInfo == null) return ''
    const bits: string[] = []
    if (albumInfo.author) bits.push(`作者 ${albumInfo.author}`)
    if (albumInfo.teller) bits.push(`播音 ${albumInfo.teller}`)
    return bits.join(' · ')
  }, [albumInfo])
  const metaParts = useMemo(() => {
    if (albumInfo == null) return []
    const parts: string[] = []
    if (albumInfo.count) parts.push(`${albumInfo.count} 集`)
    parts.push(audiobookStatusLabel(albumInfo.status))
    if (albumInfo.play_count) parts.push(`${formatPlayCount(albumInfo.play_count)}播放`)
    return parts
  }, [albumInfo])
  const introText = albumInfo?.synopsis || albumInfo?.intro || ''

  // 封面种子与底纹：用专辑坐标，页内页外同一张底
  const artSeed = `tingyou:${album.id}`
  const [bgC1, bgC2] = useMemo(() => pickArtPalette(artSeed), [artSeed])
  const heroArtUri = albumInfo?.cover_url || album.cover_url || undefined

  // FixedWindowList 直传 (item, index)；行距由 rowGap 统一垫，SongRow 不再自带 marginBottom
  const renderItem = useCallback((item: LX.Music.MusicInfoOnline, index: number) => {
    const active = nowPlaying.id === item.id
    return (
      <SongRow
        {...toSongDisplay(item, true)}
        musicInfo={item}
        active={active}
        playing={active && nowPlaying.playing}
        onPress={() => { playAt(index) }}
      />
    )
  }, [nowPlaying.id, nowPlaying.playing, playAt])

  const keyExtractor = useCallback((item: LX.Music.MusicInfoOnline) => item.id, [])

  // 内容留白样式缓存：避免每帧现造对象让 VirtualizedList 重布局（与歌单详情同一口径）
  const listContentStyle = useMemo(() => ({
    paddingTop: top + (wide?.statusReserve ?? PL_LAYER.paddingTopReserve),
    paddingHorizontal: layerPaddingX ?? PL_LAYER.paddingX,
    paddingBottom: PL_LAYER.paddingBottom + bottom,
  }), [top, bottom, wide, layerPaddingX])

  const headerNode = (
    <View>
      <PlTop
        crumbText={NEW_UI_ABK_LABELS.crumb}
        backLabel={NEW_UI_ABK_LABELS.back}
        onBack={goBack}
        right={{
          kind: 'fav',
          collected: favorited,
          onPress: handleToggleFavorite,
          label: favorited ? NEW_UI_ABK_LABELS.unfavorite : NEW_UI_ABK_LABELS.favorite,
        }}
      />
      <PlaylistHero
        artSeed={artSeed}
        artUri={heroArtUri}
        name={albumInfo?.title || album.title}
        sub={heroSub}
        metaTag={albumInfo?.type || albumInfo?.cat || NEW_UI_ABK_LABELS.crumb}
        metaParts={metaParts}
      />
      {introText.length > 0 && (
        <Section
          sub
          title={NEW_UI_ABK_LABELS.intro}
          right={
            <FoldToggle
              label={introExpanded ? NEW_UI_ABK_LABELS.introCollapse : NEW_UI_ABK_LABELS.introExpand}
              expanded={introExpanded}
              onPress={toggleIntro}
            />
          }
        >
          <Text
            numberOfLines={introExpanded ? undefined : 3}
            style={[styles.intro, { color: theme.colors.text2 }]}
          >
            {introText}
          </Text>
        </Section>
      )}
      {/* 继续收听主钮：有记录且本专辑没在播才出现；实心档规格与「播放全部」一致 */}
      {resumeTarget != null && (
        <View style={styles.resumeRow}>
          <GhostButton
            label={NEW_UI_ABK_LABELS.resume(resumeTarget.chapterIdx)}
            icon="play"
            fill={false}
            solid
            style={styles.resumeBtn}
            onPress={handleResume}
          />
        </View>
      )}
      <PlActions
        playAllLabel={NEW_UI_ABK_LABELS.playAll}
        onPlayAll={handlePlayAll}
        shuffleLabel={NEW_UI_ABK_LABELS.shuffle}
        onShuffle={handleShuffle}
      />
    </View>
  )

  // 章节一次性全量在手，列表尾收一句「没有更多了」与两页语义对齐
  const listFooter = <PagingEnd text={NEW_UI_PAGING_END_TEXT} />

  // 数据未就绪不挂空列表：头部骨架 + 状态提示先行，就绪后整层交给 FlatList
  const showList = opened && status === 'ready' && songs.length > 0
  const fallbackTip = status === 'error'
    ? (
      <Pressable onPress={load}>
        <EmptyTip variant="layer" text={NEW_UI_AUDIOBOOK_EMPTY.detailError} />
      </Pressable>
      )
    : status === 'ready'
      ? <EmptyTip variant="layer" text={NEW_UI_AUDIOBOOK_EMPTY.chaptersEmpty} />
      : (
        <PagingStatus disabled loading text={NEW_UI_AUDIOBOOK_STATUS.chaptersLoading} />
        )

  return (
    <View
      nativeID="newui.audiobookDetail.content"
      style={[styles.root, { backgroundColor: theme.colors.bg }]}
    >
      {/* 氛围渐隐底纹：压在内容之下、不吃触摸（与歌单详情同款降级纯渐变） */}
      <CoverWash
        colors={[bgC1, bgC2]}
        alpha={PL_LAYER.bgAlpha}
        heightRatio={PL_LAYER.bgHeightRatio}
      />
      {showList ? (
        <FixedWindowList
          ref={listRef}
          style={styles.list}
          data={songs}
          // 定高章节行：窗口自管、contentSize 第一帧即准，绕开 VirtualizedList
          // 在 detach/attach 后 contentLength 归零锁死渲染窗口、只显示首批 12 行的问题
          rowHeight={ROW_HEIGHT}
          rowGap={ROW_GAP}
          renderItem={renderItem}
          keyExtractor={keyExtractor}
          ListHeaderComponent={
            <View onLayout={e => {
              // 头部累计高 = 容器 paddingTop + 头部实测高：入场定位偏移的基准
              const { y, height } = e.nativeEvent.layout
              rowsTopRef.current = y + height
            }}>
              {headerNode}
            </View>
          }
          ListFooterComponent={listFooter}
          onLayout={e => { viewportRef.current = e.nativeEvent.layout.height }}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={listContentStyle}
        />
      ) : (
        <View style={[styles.fallback, listContentStyle]}>
          {headerNode}
          {fallbackTip}
        </View>
      )}
      {/* 提示胶囊：屏幕根层最后一子 */}
      <NewUiToastHost bottomInset={bottom} />
    </View>
  )
}

AudiobookDetailScreen.displayName = 'NewUIAudiobookDetailScreen'

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  /** 列表压在氛围底纹之上，容器必须吃满剩余高 */
  list: {
    flex: 1,
    zIndex: Z_LAYER.layerContent,
  },
  /** 未就绪分支的骨架容器：同样 flex:1，头部不滚、提示跟在头部后 */
  fallback: {
    flex: 1,
    zIndex: Z_LAYER.layerContent,
  },
  /** 继续收听钮行：与操作排同一节奏挂在头部，钮本体吃满行宽（规格照 PlActions 的 playAll） */
  resumeRow: {
    flexDirection: 'row',
    marginTop: PL_LAYER.actionsMarginTop,
  },
  resumeBtn: {
    flex: 1,
    minWidth: 0,
  },
  intro: {
    fontSize: 13,
    lineHeight: 20,
  },
})
