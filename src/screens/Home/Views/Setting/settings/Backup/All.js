import { exportListening, importListening } from '@/core/player/listening'
import { exportPlaylistCovers, importPlaylistCovers } from '@/core/playlistCover'

export const exportBackupExtras = async() => ({
  playlistCovers: await exportPlaylistCovers(),
  listeningHistory: exportListening(),
})

export const importBackupExtras = async(backup) => {
  const { listeningHistory, playlistCovers } = backup
  if (listeningHistory !== undefined) await importListening(listeningHistory)
  if (playlistCovers !== undefined) await importPlaylistCovers(playlistCovers)
}
