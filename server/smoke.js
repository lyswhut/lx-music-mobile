import assert from 'node:assert/strict'
import { randomBytes } from 'node:crypto'

const { API_URL, ADMIN_PASSWORD } = process.env
assert.ok(API_URL && ADMIN_PASSWORD, '请设置 API_URL 和 ADMIN_PASSWORD')
const base = API_URL.replace(/\/$/, '')
const random = () => randomBytes(12).toString('hex')

async function api(token, method, path, body, status = 200) {
  const headers = { 'Content-Type': 'application/json' }
  if (token) headers.Authorization = 'Bearer ' + token
  const res = await fetch(base + path, { method, headers, body: JSON.stringify(body), signal: AbortSignal.timeout(25000) })
  assert.equal(res.status, status, `${method} ${path} returned ${res.status}, expected ${status}`)
  return res.json()
}

const login = (username, password, status) => api(null, 'POST', '/login', { username, password }, status)
const { token: admin, expiresAt } = await login('admin', ADMIN_PASSWORD)
const temporary = new Set()
async function create() {
  const account = { username: 'smoke_' + random(), password: random() }
  await api(admin, 'POST', '/users', account)
  temporary.add(account.username)
  return login(account.username, account.password)
}

try {
  assert.ok(Math.abs(expiresAt - Date.now() - 30 * 86400000) < 600000, '登录有效期应为 30 天')
  const a = await create()
  const b = await create()
  const path = '/users/' + a.user.id
  await api(a.token, 'GET', '/users', undefined, 403)
  await api(null, 'GET', '/source', undefined, 401)
  const { script } = await api(a.token, 'GET', '/source')
  assert.ok(script.startsWith('/*') && script.includes('*/'), '远端音源脚本无效')
  console.log('登录有效期、管理员权限和音源通过，脚本长度', script.length)

  const data = { settings: { theme: '深色' }, library: { loveList: [{ id: random() }] } }
  await api(a.token, 'PUT', '/snapshot', { version: 0, data })
  await api(a.token, 'PUT', '/snapshot', { version: 0, data: {} }, 409)
  assert.deepEqual(await api(a.token, 'GET', '/snapshot'), { version: 1, data })
  assert.deepEqual(await api(a.token, 'GET', '/snapshot?version=1'), { version: 1, unchanged: true })
  assert.deepEqual(await api(b.token, 'GET', '/snapshot'), { version: 0, data: null })
  console.log('账号隔离、增量检查和过期版本拒写通过')

  await api(admin, 'PATCH', path, { enabled: false })
  await api(a.token, 'GET', '/me', undefined, 401)
  await api(admin, 'PATCH', path, { enabled: true })
  await api(a.token, 'GET', '/me', undefined, 401)
  const username = 'smoke_' + random()
  const password = random()
  await api(admin, 'PATCH', path, { username, password })
  temporary.add(username)
  const session = await login(username, password)
  assert.equal(session.user.id, a.user.id)
  await api(admin, 'PATCH', path, { password: random() })
  await api(session.token, 'GET', '/me', undefined, 401)
  await login(username, password, 401)
  await api(admin, 'DELETE', '/users/' + b.user.id)
  await api(b.token, 'GET', '/snapshot', undefined, 401)
  console.log('创建、禁用、启用、修改、重置密码、删除和会话失效通过')
} finally {
  const { users } = await api(admin, 'GET', '/users')
  for (const user of users) {
    if (temporary.has(user.username)) await api(admin, 'DELETE', '/users/' + user.id)
  }
  await api(admin, 'POST', '/logout')
  await api(admin, 'GET', '/me', undefined, 401)
  console.log('临时账号已清理，退出登录通过')
}
