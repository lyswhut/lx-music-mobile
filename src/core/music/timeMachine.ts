import { useMemo } from 'react'
import { getListeningRecord, useListening, type ListeningRecord } from '@/core/player/listening'
import { dateFormat } from '@/utils/common'

export interface TimeMachineResult {
  kind: 'anniversary' | 'month_ago' | 'earliest'
  labelKey: string
  dateLabel: string
  tracks: LX.Music.MusicInfo[]
}

export const getTrackListeningHistory = (songId: string) => {
  const record = getListeningRecord(songId)
  if (!record) return null
  const { firstAt, lastAt, count, ms } = record
  return { firstAt, lastAt, count, ms }
}

export const useTrackListeningHistory = (songId?: string | null) => {
  useListening()
  return songId ? getTrackListeningHistory(songId) : null
}

const dayKey = (date: Date) => dateFormat(date, 'Y-M-D')

// Look up only the local calendar days in the window, including plays spanning midnight.
const inWindow = (history: ListeningRecord[], kind: 'anniversary' | 'month_ago', center: Date, radius: number): TimeMachineResult | null => {
  const days: string[] = []
  for (let offset = -radius; offset <= radius; offset++) {
    days.push(dayKey(new Date(center.getFullYear(), center.getMonth(), center.getDate() + offset)))
  }
  const hits = []
  let first = days.length
  let last = 0
  for (const { song, daily } of history) {
    if (!daily) continue
    let count = 0
    let ms = 0
    for (let i = 0; i < days.length; i++) {
      const day = daily[days[i]]
      if (!day || (!day.count && !day.ms)) continue
      first = Math.min(first, i)
      last = Math.max(last, i)
      count += day.count
      ms += day.ms
    }
    if (count || ms) hits.push({ song, count, ms })
  }
  if (!hits.length) return null
  return {
    kind,
    labelKey: 'timemachine_' + kind,
    dateLabel: first == last ? days[first] : days[first] + ' – ' + days[last],
    tracks: hits.sort((a, b) => b.count - a.count || b.ms - a.ms).map(hit => hit.song),
  }
}

export const useTimeMachine = (): TimeMachineResult | null => {
  const history = useListening()
  const today = new Date().setHours(0, 0, 0, 0)
  return useMemo(() => {
    if (!history.length) return null
    const date = new Date(today)
    const year = date.getFullYear()
    const month = date.getMonth()
    const day = date.getDate()
    // Clamp Feb 29 to Feb 28 when looking back into a non-leap year.
    const anniversary = new Date(year - 1, month, Math.min(day, new Date(year - 1, month + 1, 0).getDate()))
    const match = inWindow(history, 'anniversary', anniversary, 3) ??
      inWindow(history, 'month_ago', new Date(year, month, day - 30), 5)
    if (match) return match
    const earliest = [...history].sort((a, b) => a.firstAt - b.firstAt).slice(0, 12)
    return {
      kind: 'earliest',
      labelKey: 'timemachine_earliest',
      dateLabel: dayKey(new Date(earliest[0].firstAt)),
      tracks: earliest.map(record => record.song),
    }
  }, [history, today])
}
