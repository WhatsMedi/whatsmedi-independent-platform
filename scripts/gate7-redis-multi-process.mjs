import { createHash, randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import net from 'node:net'
import tls from 'node:tls'
import { setTimeout as delay } from 'node:timers/promises'

const LIMIT = 7
const WINDOW_MS = 1_800
const WINDOW_SCRIPT = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if ttl < 0 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
  ttl = tonumber(ARGV[1])
end
return { count, ttl }
`

let stage = 'initialization'

function parseResp(buffer, offset = 0) {
  const type = buffer[offset]
  const lineEnd = buffer.indexOf('\r\n', offset + 1)
  if (lineEnd < 0) return null
  const line = buffer.toString('utf8', offset + 1, lineEnd)
  const nextLine = lineEnd + 2
  if (type === 43) return { value: line, next: nextLine }
  if (type === 45) return { error: true, value: line, next: nextLine }
  if (type === 58) return { value: Number(line), next: nextLine }
  if (type === 36) {
    const length = Number(line)
    if (length === -1) return { value: null, next: nextLine }
    if (buffer.length < nextLine + length + 2) return null
    return { value: buffer.toString('utf8', nextLine, nextLine + length), next: nextLine + length + 2 }
  }
  if (type === 42) {
    const length = Number(line)
    if (length === -1) return { value: null, next: nextLine }
    const values = []
    let cursor = nextLine
    for (let i = 0; i < length; i += 1) {
      const parsed = parseResp(buffer, cursor)
      if (!parsed) return null
      if (parsed.error) return parsed
      values.push(parsed.value)
      cursor = parsed.next
    }
    return { value: values, next: cursor }
  }
  throw new Error('resp_type_invalid')
}

function encodeCommand(args) {
  const parts = [`*${args.length}\r\n`]
  for (const arg of args) {
    const value = Buffer.isBuffer(arg) ? arg : Buffer.from(String(arg))
    parts.push(`$${value.length}\r\n`, value, '\r\n')
  }
  return Buffer.concat(parts.map((part) => Buffer.isBuffer(part) ? part : Buffer.from(part)))
}

async function connectRedis(connectionString) {
  const url = new URL(connectionString)
  if (!['redis:', 'rediss:'].includes(url.protocol)) throw new Error('redis_scheme_invalid')
  const port = Number(url.port || 6379)
  const socket = url.protocol === 'rediss:'
    ? tls.connect({ host: url.hostname, port, servername: url.hostname })
    : net.connect({ host: url.hostname, port })
  socket.setTimeout(5_000, () => socket.destroy(new Error('redis_timeout')))
  let buffer = Buffer.alloc(0)
  const waiting = []
  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk])
    while (waiting.length) {
      const parsed = parseResp(buffer)
      if (!parsed) break
      buffer = buffer.subarray(parsed.next)
      const pending = waiting.shift()
      if (parsed.error) pending.reject(new Error('redis_command_failed'))
      else pending.resolve(parsed.value)
    }
  })
  socket.on('error', () => {
    while (waiting.length) waiting.shift().reject(new Error('redis_socket_failed'))
  })
  await new Promise((resolve, reject) => {
    const event = url.protocol === 'rediss:' ? 'secureConnect' : 'connect'
    socket.once(event, resolve)
    socket.once('error', () => reject(new Error('redis_connect_failed')))
  })
  const command = (...args) => new Promise((resolve, reject) => {
    waiting.push({ resolve, reject })
    socket.write(encodeCommand(args))
  })
  const password = url.password ? decodeURIComponent(url.password) : ''
  const username = url.username ? decodeURIComponent(url.username) : ''
  if (password) {
    if (username) await command('AUTH', username, password)
    else await command('AUTH', password)
  }
  const database = url.pathname.replace(/^\//, '')
  if (database && database !== '0') await command('SELECT', database)
  return {
    command,
    close: () => new Promise((resolve) => { socket.end(resolve); setTimeout(resolve, 100) }),
  }
}

async function worker() {
  const client = await connectRedis(process.env.REDIS_URL)
  let allowed = 0
  let denied = 0
  let ttl = 0
  try {
    for (let i = 0; i < 8; i += 1) {
      const result = await client.command('EVAL', WINDOW_SCRIPT, '1', process.env.GATE7_REDIS_TEST_KEY, String(WINDOW_MS))
      if (Number(result[0]) <= LIMIT) allowed += 1
      else denied += 1
      ttl = Number(result[1])
    }
  } finally {
    await client.close()
  }
  process.stdout.write(JSON.stringify({ requests: 8, allowed, denied, ttl }))
}

function runWorker(testKey) {
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [import.meta.filename, '--worker'], {
      cwd: process.cwd(),
      env: { ...process.env, GATE7_REDIS_TEST_KEY: testKey },
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    })
    let output = ''
    child.stdout.setEncoding('utf8')
    child.stdout.on('data', (chunk) => { output += chunk })
    child.on('error', () => reject(new Error('worker_start_failed')))
    child.on('close', (code) => {
      try {
        const result = JSON.parse(output)
        if (code !== 0) reject(new Error('worker_failed'))
        else resolve(result)
      } catch {
        reject(new Error('worker_result_invalid'))
      }
    })
  })
}

async function main() {
  if (process.argv.includes('--worker')) return worker()
  stage = 'configuration'
  if (!process.env.REDIS_URL) throw new Error('redis_config_missing')
  const testId = randomUUID()
  const testKey = `wacrm:rate:v1:${createHash('sha256').update(`gate7:${testId}`).digest('hex')}`
  stage = 'separate_processes'
  const [first, second] = await Promise.all([runWorker(testKey), runWorker(testKey)])
  const allowed = first.allowed + second.allowed
  const denied = first.denied + second.denied
  if (allowed !== LIMIT || denied !== 9 || first.requests + second.requests !== 16) throw new Error('shared_counter_assertion_failed')
  if ([first, second].some(({ ttl }) => ttl <= 0 || ttl > WINDOW_MS)) throw new Error('ttl_assertion_failed')

  stage = 'ttl_expiry_and_restart'
  const afterRestart = await connectRedis(process.env.REDIS_URL)
  try {
    const expiresAt = Date.now() + WINDOW_MS + 1_000
    while (Number(await afterRestart.command('EXISTS', testKey)) !== 0) {
      if (Date.now() > expiresAt) throw new Error('ttl_expiry_failed')
      await delay(100)
    }
    const fresh = await afterRestart.command('EVAL', WINDOW_SCRIPT, '1', testKey, String(WINDOW_MS))
    if (Number(fresh[0]) !== 1 || Number(fresh[1]) <= 0) throw new Error('fresh_window_failed')
    await afterRestart.command('DEL', testKey)
  } finally {
    await afterRestart.close()
  }

  stage = 'isolated_failure_and_recovery'
  let failureObserved = false
  try { await connectRedis('redis://127.0.0.1:1') } catch { failureObserved = true }
  const recovered = await connectRedis(process.env.REDIS_URL)
  try {
    if (!failureObserved || await recovered.command('PING') !== 'PONG') throw new Error('recovery_failed')
  } finally {
    await recovered.close()
  }

  console.log(JSON.stringify({
    operation: 'gate7_redis_multi_process',
    status: 'verified',
    independentProcesses: 2,
    requests: 16,
    sharedLimit: LIMIT,
    allowed,
    denied,
    ttlExpiryAndFreshWindow: true,
    isolatedConnectionFailureThenRecovery: true,
    redisUrlLogged: false,
    keyNamesLogged: false,
  }))
}

main().catch(() => {
  console.error(JSON.stringify({ operation: 'gate7_redis_multi_process', status: 'failed', failedStage: stage }))
  process.exitCode = 1
})
