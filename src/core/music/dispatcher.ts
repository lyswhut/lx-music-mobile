import BackgroundTimer from 'react-native-background-timer'

/**
 * 换源时并发取链：候选按顺序逐个发起，先拿到可用地址的胜出。
 * 音源脚本跑在 JS 沙箱里没法真正取消请求，落败的只能在结果返回后丢弃。
 */

const STAGGER_GAP = 250
const TASK_TIMEOUT = 15000
const FAIL_COOLDOWN = 8000
const COOLDOWN_LIMIT = 200

export interface RaceTask<T> {
  key: string
  run: () => Promise<T | null>
}

export interface RaceOptions {
  gap?: number
  timeout?: number
}

export interface RaceResult<T> {
  value: T
  index: number
}

export interface RaceError extends Error {
  errors?: unknown[]
}

const cooldownMap = new Map<string, number>()

const isCoolingDown = (key: string) => {
  const expireAt = cooldownMap.get(key)
  if (expireAt == null) return false
  if (expireAt > Date.now()) return true
  cooldownMap.delete(key)
  return false
}

const markFailed = (key: string) => {
  if (cooldownMap.size >= COOLDOWN_LIMIT) {
    const now = Date.now()
    for (const [itemKey, expireAt] of cooldownMap) {
      if (expireAt <= now) cooldownMap.delete(itemKey)
    }
  }
  cooldownMap.set(key, Date.now() + FAIL_COOLDOWN)
}

export const findRaceError = (error: unknown, message: string): Error | null => {
  if (!(error instanceof Error)) return null
  const errors = (error as RaceError).errors ?? []
  const hit = errors.find(item => item instanceof Error && item.message == message)
  return hit instanceof Error ? hit : null
}

export const withTimeout = async<T>(promise: Promise<T>, timeout: number, key: string): Promise<T> => {
  return await new Promise<T>((resolve, reject) => {
    let timer: number | null = BackgroundTimer.setTimeout(() => {
      timer = null
      reject(new Error(`[${key}] timeout`))
    }, timeout)
    const settle = () => {
      if (timer == null) return
      BackgroundTimer.clearTimeout(timer)
      timer = null
    }
    promise.then(
      (value) => {
        settle()
        resolve(value)
      },
      (err: unknown) => {
        settle()
        reject(err instanceof Error ? err : new Error(String(err)))
      },
    )
  })
}

/**
 * 并发取链，返回第一个有效结果，全部失败时抛带 errors 的错误。
 * 处于冷却期的候选会直接跳过。
 */
export const staircaseRace = async<T>(tasks: Array<RaceTask<T>>, options: RaceOptions = {}): Promise<RaceResult<T>> => {
  const gap = options.gap ?? STAGGER_GAP
  const timeout = options.timeout ?? TASK_TIMEOUT
  const runnable = tasks
    .map((task, index) => ({ task, index }))
    .filter(({ task }) => !isCoolingDown(task.key))

  return await new Promise<RaceResult<T>>((resolve, reject) => {
    if (!runnable.length) {
      reject(new Error('no runnable task'))
      return
    }

    const errors: unknown[] = []
    let cursor = 0
    let active = 0
    let settled = false
    let nextTimer: number | null = null

    const clearNext = () => {
      if (nextTimer == null) return
      BackgroundTimer.clearTimeout(nextTimer)
      nextTimer = null
    }

    const tryFinish = () => {
      if (settled || active > 0 || cursor < runnable.length) return
      settled = true
      clearNext()
      const error: RaceError = new Error('all candidates failed')
      error.errors = errors
      reject(error)
    }

    const settleOk = (index: number, value: T) => {
      if (settled) return
      settled = true
      clearNext()
      resolve({ value, index })
    }

    const pump = () => {
      nextTimer = null
      if (settled) return
      if (cursor >= runnable.length) {
        tryFinish()
        return
      }
      const { task, index } = runnable[cursor++]
      active++
      void withTimeout(Promise.resolve().then(async() => await task.run()), timeout, task.key).then((value) => {
        active--
        if (settled) return
        if (value == null) {
          errors.push(new Error(`[${task.key}] empty result`))
          markFailed(task.key)
          tryFinish()
          return
        }
        settleOk(index, value)
      }).catch((err: unknown) => {
        active--
        if (settled) return
        errors.push(err)
        markFailed(task.key)
        tryFinish()
      })
      if (cursor < runnable.length) nextTimer = BackgroundTimer.setTimeout(pump, gap)
    }

    pump()
  })
}
