/**
 * 听书数据层桶口：站点接口、章节→曲目映射、id 约定工具统一出口；
 * 收藏（shelf）与收听进度（progress）两个本地 store 一并从这里走。
 */
export {
  AUDIOBOOK_ID_PREFIX,
  AUDIOBOOK_SOURCE,
  audiobookListId,
  chaptersToSongs,
  fetchAlbum,
  fetchAlbumList,
  fetchChapters,
  fetchPlayUrl,
  fetchSearchAlbums,
  songToChapterRef,
  type TyAlbum,
  type TyAlbumListItem,
  type TyAlbumPage,
  type TyChapter,
  type TyChapterRef,
  type TySearchAlbum,
  type TySearchPage,
  type TySection,
} from './api'
export {
  getShelfSnapshot,
  isFavorited,
  subscribeShelf,
  toggleFavorite,
  type TyShelfAlbum,
  type TyShelfAlbumInput,
} from './shelf'
export {
  getAudiobookProgress,
  saveAudiobookProgress,
  startAudiobookProgressRecorder,
  subscribeAudiobookProgress,
  type TyAlbumProgress,
} from './progress'
