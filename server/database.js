import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { promisify } from 'node:util'
import { gzip } from 'node:zlib'
import mysql from 'mysql2/promise'

const derive = promisify(scrypt)
const compress = promisify(gzip)
const pool = mysql.createPool({
  host: process.env.DB_HOST,
  port: Number(process.env.DB_PORT),
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  serverPublicKey: process.env.DB_PUBLIC_KEY && readFileSync(process.env.DB_PUBLIC_KEY),
  database: process.env.DB_NAME,
  charset: 'utf8mb4',
  connectionLimit: 2,
  queueLimit: 20,
})

export class ApiError extends Error {
  constructor(status, message) {
    super(message)
    this.status = status
  }
}

async function query(sql, params = []) {
  const [rows] = await pool.execute(sql, params)
  return rows
}

function userName(value) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > 64 || /\p{Cc}/u.test(value)) {
    throw new ApiError(400, '用户名须为 1 至 64 个字符')
  }
  return value.trim()
}

async function passwordHash(password, salt = randomBytes(16)) {
  if (typeof password !== 'string' || password.length < 8 || password.length > 128) {
    throw new ApiError(400, '密码须为 8 至 128 个字符')
  }
  return Buffer.concat([salt, await derive(password, salt, 32)])
}

export async function initDatabase() {
  await query(`CREATE TABLE IF NOT EXISTS users (
    id INT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
    username VARCHAR(64) NOT NULL UNIQUE,
    password_hash BINARY(48) NOT NULL,
    is_admin BOOLEAN NOT NULL DEFAULT 0,
    enabled BOOLEAN NOT NULL DEFAULT 1,
    version INT UNSIGNED NOT NULL DEFAULT 0,
    snapshot LONGBLOB
  ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`)
  await query(`CREATE TABLE IF NOT EXISTS sessions (
    token_hash BINARY(32) PRIMARY KEY,
    user_id INT UNSIGNED NOT NULL,
    expires_at BIGINT NOT NULL,
    INDEX (expires_at),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) ENGINE=InnoDB`)
  const [admin] = await query('SELECT id FROM users WHERE is_admin = 1')
  if (!admin) {
    await query("INSERT INTO users (username, password_hash, is_admin) VALUES ('admin', ?, 1)",
      [await passwordHash(process.env.ADMIN_PASSWORD)])
  }
  delete process.env.ADMIN_PASSWORD
}

export async function health() {
  await query('SELECT 1')
  return { ok: true }
}

const tokenHash = token => createHash('sha256').update(token).digest()
const publicUser = row => ({ id: row.id, username: row.username, isAdmin: !!row.is_admin })

export async function login({ username, password }) {
  const [row] = await query('SELECT id, username, password_hash, is_admin FROM users WHERE username = ? AND enabled = 1',
    [userName(username)])
  const candidate = await passwordHash(password, row?.password_hash.subarray(0, 16))
  if (!row || !timingSafeEqual(candidate, row.password_hash)) {
    throw new ApiError(401, '用户名或密码错误，或账号已禁用')
  }

  const token = randomBytes(32).toString('base64url')
  const now = Date.now()
  const expiresAt = now + 30 * 24 * 60 * 60 * 1000
  await query('DELETE FROM sessions WHERE expires_at <= ?', [now])
  // Recheck after scrypt in case an administrator reset the password or disabled the account.
  const result = await query(`INSERT INTO sessions (token_hash, user_id, expires_at)
    SELECT ?, id, ? FROM users WHERE id = ? AND enabled = 1 AND password_hash = ?`,
    [tokenHash(token), expiresAt, row.id, candidate])
  if (!result.affectedRows) throw new ApiError(401, '账号已变更，请重新登录')
  return { token, expiresAt, user: publicUser(row) }
}

export async function authenticate(header) {
  const match = /^Bearer ([\w-]{43})$/.exec(header)
  if (!match) throw new ApiError(401, '请先登录')
  const hash = tokenHash(match[1])
  const [row] = await query(`SELECT u.id, u.username, u.is_admin, s.expires_at
    FROM sessions s JOIN users u ON s.user_id = u.id
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.enabled = 1`, [hash, Date.now()])
  if (!row) throw new ApiError(401, '登录已失效，请重新登录')
  return { hash, user: publicUser(row), expiresAt: row.expires_at }
}

export async function logout(hash) {
  await query('DELETE FROM sessions WHERE token_hash = ?', [hash])
  return {}
}

export async function listUsers() {
  const rows = await query('SELECT id, username, is_admin, enabled FROM users ORDER BY id')
  return { users: rows.map(row => ({ ...publicUser(row), enabled: !!row.enabled })) }
}

export async function createUser({ username, password }) {
  await query('INSERT INTO users (username, password_hash) VALUES (?, ?)', [userName(username), await passwordHash(password)])
  return {}
}

export async function updateUser(id, changes) {
  const fields = {}
  if ('username' in changes) fields.username = userName(changes.username)
  if ('password' in changes) fields.password_hash = await passwordHash(changes.password)
  if ('enabled' in changes) {
    if (typeof changes.enabled !== 'boolean') throw new ApiError(400, '账号状态无效')
    fields.enabled = changes.enabled
  }
  const assignments = Object.keys(fields).map(key => `${key} = ?`)
  if (!assignments.length) throw new ApiError(400, '请选择要修改的字段')

  const db = await pool.getConnection()
  try {
    await db.beginTransaction()
    const [result] = await db.execute(`UPDATE users SET ${assignments.join(', ')} WHERE id = ? AND is_admin = 0`,
      [...Object.values(fields), id])
    if (!result.affectedRows) throw new ApiError(404, '普通用户不存在')
    if (fields.password_hash || fields.enabled === false) {
      await db.execute('DELETE FROM sessions WHERE user_id = ?', [id])
    }
    await db.commit()
  } catch (err) {
    await db.rollback()
    throw err
  } finally {
    db.release()
  }
  return {}
}

export async function deleteUser(id) {
  const result = await query('DELETE FROM users WHERE id = ? AND is_admin = 0', [id])
  if (!result.affectedRows) throw new ApiError(404, '普通用户不存在')
  return {}
}

export async function readSnapshot(id, version) {
  const [row] = await query('SELECT version, IF(version = ?, NULL, snapshot) AS snapshot FROM users WHERE id = ?', [version, id])
  if (!row) throw new ApiError(401, '账号已删除')
  if (row.version === version) return { version, unchanged: true }
  return row.snapshot ?? { version: 0, data: null }
}

export async function saveSnapshot(hash, { version, data }) {
  if (!Number.isSafeInteger(version) || version < 0 || !data || typeof data !== 'object' || Array.isArray(data)) {
    throw new ApiError(400, '同步数据格式错误')
  }
  // Store the complete GET response compressed so readers can stream it without parsing it again.
  const snapshot = await compress(JSON.stringify({ version: version + 1, data }))
  const result = await query(`UPDATE users u JOIN sessions s ON s.user_id = u.id
    SET u.snapshot = ?, u.version = u.version + 1
    WHERE s.token_hash = ? AND s.expires_at > ? AND u.enabled = 1 AND u.version = ?`,
    [snapshot, hash, Date.now(), version])
  if (!result.affectedRows) throw new ApiError(409, '远端数据已更新，请重新同步')
  return { version: version + 1 }
}
