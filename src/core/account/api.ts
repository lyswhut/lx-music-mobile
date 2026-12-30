import { currentSession } from '@/plugins/accountStorage'

const base = 'https://comic.fenda.cc/yuntone/api'

export class ApiError extends Error {
  constructor(public status: number, message: string) {
    super(message)
  }
}

export const request = async<T>(path: string, method = 'GET', data?: object): Promise<T> => {
  const session = currentSession()
  const controller = new AbortController()
  const timeout = setTimeout(() => { controller.abort() }, path == '/logout' ? 3500 : 25000)
  try {
    const response = await fetch(base + path, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(session && { Authorization: 'Bearer ' + session.token }),
      },
      body: JSON.stringify(data),
      signal: controller.signal,
    })
    if (response.status == 413) throw new ApiError(413, '资料库超过了 16 MB 同步上限')
    const body = await response.json()
    if (!response.ok) throw new ApiError(response.status, String(body.error))
    return body
  } finally {
    clearTimeout(timeout)
  }
}
