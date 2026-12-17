export type UndoSnackbarPayload = Parameters<typeof global.app_event.showUndoSnackbar>[0]
type Listener = (payload: UndoSnackbarPayload) => void

const hosts: Listener[] = []
const forwarded = new WeakSet<UndoSnackbarPayload>()
let pending: UndoSnackbarPayload | undefined

// Native screens can stay mounted behind the current screen. Only the top host owns the action.
const deliver = (payload: UndoSnackbarPayload) => {
  const host = hosts[hosts.length - 1]
  if (host) host(payload)
  else pending = payload
}

const receive = (payload: UndoSnackbarPayload) => {
  if (!forwarded.delete(payload)) deliver({ ...payload })
}

export const subscribeUndoSnackbar = (listener: Listener) => {
  if (!hosts.length) global.app_event.on('showUndoSnackbar', receive)
  hosts.push(listener)
  if (pending) {
    listener(pending)
    pending = undefined
  }
  return () => {
    hosts.splice(hosts.indexOf(listener), 1)
    if (!hosts.length) global.app_event.off('showUndoSnackbar', receive)
  }
}

export const showUndoSnackbar = (payload: UndoSnackbarPayload) => {
  // Event.emit runs asynchronously. Give each call its own identity to ignore just its echo.
  const notice = { ...payload }
  forwarded.add(notice)
  global.app_event.showUndoSnackbar(notice)
  deliver(notice)
}
