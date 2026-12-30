import { getData, saveData } from '@/plugins/storage'
import { ApiError, request } from './api'
import { same } from './merge'
import { applySnapshot, mergeSnapshots, parseSnapshot, readSnapshot, type Snapshot } from './snapshot'

interface Baseline {
  version: number
  data: Snapshot
}

interface Remote { version: number, unchanged?: boolean, data?: unknown }
const key = 'account.sync.baseline'

const reconcile = async(base: Baseline | null) => {
  const remote = await request<Remote>(base ? '/snapshot?version=' + base.version : '/snapshot')
  if (!Number.isSafeInteger(remote.version) || remote.version < 0) throw new Error('无效的同步版本')
  const data = remote.unchanged && base ? base.data : remote.version ? parseSnapshot(remote.data) : null
  const local = await readSnapshot()
  // Take the common case without re-merging, reordering or rewriting the local library.
  if (remote.unchanged && same(local, data)) return
  const next = data && !remote.unchanged ? mergeSnapshots(base?.data ?? null, local, data) : local
  const write = !same(next, data)
  const { version } = write
    ? await request<{ version: number }>('/snapshot', 'PUT', { version: remote.version, data: next })
    : remote
  if (!same(local, next)) {
    // The listener may have edited a playlist during the upload.
    const current = write ? await readSnapshot() : local
    await applySnapshot(same(local, current) ? next : mergeSnapshots(local, current, next), current)
  }
  await saveData(key, { version, data: next })
}

export const synchronize = async() => {
  const base = await getData<Baseline>(key)
  try {
    await reconcile(base)
  } catch (err) {
    if (!(err instanceof ApiError && err.status == 409)) throw err
    // Another device just won the compare-and-set. Re-read and merge once.
    await reconcile(base)
  }
}
