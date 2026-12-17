import { createServer } from 'node:http'
import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import {
  ApiError, authenticate, createUser, deleteUser, health, initDatabase, listUsers,
  login, logout, readSnapshot, saveSnapshot, updateUser,
} from './database.js'

const decompress = promisify(gunzip)
const attempts = new Map()
setInterval(() => attempts.clear(), 60_000).unref()

async function readBody(req, limit = 4096) {
  const chunks = []
  let size = 0
  for await (const chunk of req) {
    size += chunk.length
    if (size > limit) throw new ApiError(413, '请求数据过大')
    chunks.push(chunk)
  }
  let body
  try {
    body = JSON.parse(Buffer.concat(chunks).toString())
  } catch {
    throw new ApiError(400, 'JSON 格式错误')
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw new ApiError(400, '请求格式错误')
  return body
}

async function source() {
  try {
    const res = await fetch(process.env.SOURCE_URL, { signal: AbortSignal.timeout(15000), redirect: 'error' })
    if (!res.ok) throw new ApiError(502, '远端音源请求失败')
    const script = (await res.text()).trim()
    if (!script.startsWith('/*') || !script.includes('*/')) throw new ApiError(502, '远端音源格式错误')
    return { script }
  } catch (err) {
    if (err instanceof ApiError) throw err
    // Fetch errors can contain the private upstream URL.
    throw new ApiError(502, '远端音源暂时不可用')
  }
}

async function handle(req) {
  const { pathname, searchParams } = new URL(req.url, 'http://localhost')
  const route = `${req.method} ${pathname}`
  if (route === 'GET /health') return health()
  if (route === 'POST /login') {
    const ip = req.headers['x-real-ip'] || req.socket.remoteAddress
    const count = (attempts.get(ip) ?? 0) + 1
    if (count > 12) throw new ApiError(429, '登录过于频繁，请稍后重试')
    attempts.set(ip, count)
    const session = await login(await readBody(req))
    attempts.delete(ip)
    return session
  }

  const { hash, user, expiresAt } = await authenticate(req.headers.authorization)
  switch (route) {
    case 'GET /me': return { user, expiresAt }
    case 'POST /logout': return logout(hash)
    case 'GET /source': return source()
    case 'GET /snapshot': {
      const value = searchParams.get('version')
      if (value !== null && !/^\d{1,10}$/.test(value)) throw new ApiError(400, '无效的版本号')
      return readSnapshot(user.id, value === null ? null : Number(value))
    }
    case 'PUT /snapshot': return saveSnapshot(hash, await readBody(req, 16 * 1024 * 1024))
  }

  if (!user.isAdmin) throw new ApiError(403, '仅管理员可操作')
  if (route === 'GET /users') return listUsers()
  if (route === 'POST /users') return createUser(await readBody(req))
  const match = /^\/users\/(\d{1,10})$/.exec(pathname)
  if (match) {
    const id = Number(match[1])
    if (id === user.id) throw new ApiError(403, '不能修改或删除管理员账号')
    if (req.method === 'PATCH') return updateUser(id, await readBody(req))
    if (req.method === 'DELETE') return deleteUser(id)
  }
  throw new ApiError(404, '接口不存在')
}

const server = createServer(async (req, res) => {
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  try {
    const result = await handle(req)
    if (Buffer.isBuffer(result)) {
      if (/\bgzip\b/.test(req.headers['accept-encoding'])) {
        res.setHeader('Content-Encoding', 'gzip')
        res.end(result)
      } else {
        res.end(await decompress(result))
      }
    } else {
      res.end(JSON.stringify(result))
    }
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') err = new ApiError(409, '用户名已存在')
    if (!(err instanceof ApiError)) {
      console.error('Request failed', err.code ?? err.name)
      err = new ApiError(500, '服务暂时不可用')
    }
    res.statusCode = err.status
    res.end(JSON.stringify({ error: err.message }))
  }
})

for (const name of ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'PORT', 'SOURCE_URL']) {
  if (!process.env[name]) throw new Error(`Missing ${name}`)
}
if (!process.env.SOURCE_URL.startsWith('https://') || !URL.canParse(process.env.SOURCE_URL)) {
  throw new Error('Invalid HTTPS SOURCE_URL')
}
await initDatabase()
server.listen(Number(process.env.PORT), '127.0.0.1')
