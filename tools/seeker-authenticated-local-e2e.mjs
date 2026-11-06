import { spawn, spawnSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'
import { createBrowserClient } from '@supabase/ssr'

const userId = '41e7f54e-6354-44ab-8af5-4950f568da8b'
const password = `LocalOnly-${Date.now()}-Aa1!`
const start = spawnSync('npx', ['--yes', 'supabase@3.0.0', 'start'], { encoding: 'utf8', shell: true })
if (start.status !== 0) throw new Error(`LOCAL_SUPABASE_START_FAILED:${start.stderr || start.stdout}`)
const json = start.stdout.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.startsWith('{')).map((line) => { try { return JSON.parse(line) } catch { return null } }).find(Boolean)
if (!json?.API_URL || !json.ANON_KEY || !json.SERVICE_ROLE_KEY || !json.API_URL.includes('127.0.0.1')) throw new Error('LOCAL_TARGET_REQUIRED')
const admin = createClient(json.API_URL, json.SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const { data: existing, error: readError } = await admin.auth.admin.getUserById(userId)
if (readError || !existing.user) throw new Error(`LOCAL_SEEKER_MISSING:${readError?.message ?? 'user'}`)
const { error: updateError } = await admin.auth.admin.updateUserById(userId, { password })
if (updateError) throw new Error(`LOCAL_SEEKER_PASSWORD_FAILED:${updateError.message}`)
const auth = createClient(json.API_URL, json.ANON_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
const email = existing.user.email
if (!email) throw new Error('LOCAL_SEEKER_EMAIL_MISSING')
const signed = await auth.auth.signInWithPassword({ email, password })
if (signed.error || signed.data.user?.id !== userId) throw new Error(`LOCAL_SEEKER_SIGNIN_FAILED:${signed.error?.message ?? 'wrong user'}`)
let cookies = []
const browser = createBrowserClient(json.API_URL, json.ANON_KEY, { isSingleton: false, cookies: { getAll: async () => cookies, setAll: async (next) => { for (const item of next) { cookies = cookies.filter((c) => c.name !== item.name); if (item.value) cookies.push({ name: item.name, value: item.value }) } } } })
const browserLogin = await browser.auth.signInWithPassword({ email, password })
if (browserLogin.error) throw new Error(`LOCAL_BROWSER_SESSION_FAILED:${browserLogin.error.message}`)
const app = spawn('npm', ['run', 'dev', '--', '--port', '3100'], { shell: true, env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: json.API_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: json.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: json.SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3100', NEXT_TELEMETRY_DISABLED: '1' }, stdio: 'ignore' })
try {
  for (let i = 0; i < 60; i++) { try { const probe = await fetch('http://127.0.0.1:3100/api/health'); if (probe.status < 500) break } catch {} await new Promise((resolve) => setTimeout(resolve, 500)) }
  const cookie = cookies.map(({ name, value }) => `${name}=${value}`).join('; ')
  const post = async (message, key, conversationId) => { const response = await fetch('http://127.0.0.1:3100/api/seeker/turn', { method: 'POST', headers: { 'content-type': 'application/json', cookie }, body: JSON.stringify({ message, idempotency_key: key, ...(conversationId ? { conversation_id: conversationId } : {}) }) }); return { status: response.status, body: await response.json() } }
  const first = await post('What was my HbA1c result and what does it mean?', 'seeker-local-turn-1')
  if (first.status !== 200) throw new Error(`TURN_1_FAILED:${JSON.stringify(first)}`)
  const second = await post('Do I need to do anything now?', 'seeker-local-turn-2', first.body.conversation_id)
  const missing = await post('What was my fasting glucose?', 'seeker-local-missing', first.body.conversation_id)
  const trend = await post('Has my HbA1c improved?', 'seeker-local-trend', first.body.conversation_id)
  const replay = await post('What was my HbA1c result and what does it mean?', 'seeker-local-turn-1', first.body.conversation_id)
  const unauthenticated = await fetch('http://127.0.0.1:3100/api/seeker/turn', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ message: 'What was my HbA1c result?', idempotency_key: 'seeker-local-no-session' }) })
  const invalid = await fetch('http://127.0.0.1:3100/api/seeker/turn', { method: 'POST', headers: { 'content-type': 'application/json', cookie: 'sb-invalid-session=invalid' }, body: JSON.stringify({ message: 'What was my HbA1c result?', idempotency_key: 'seeker-local-invalid-session' }) })
  const read = await admin.from('whatsmedi_seeker_turns').select('id,conversation_id,role,content,report_id,observation_id,completion_id,explanation_id,nba_id').eq('conversation_id', first.body.conversation_id).order('created_at')
  if (read.error) throw new Error(`READBACK_FAILED:${read.error.message}`)
  app.kill()
  await new Promise((resolve) => setTimeout(resolve, 1500))
  const restarted = spawn('npm', ['run', 'dev', '--', '--port', '3100'], { shell: true, env: { ...process.env, NEXT_PUBLIC_SUPABASE_URL: json.API_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY: json.ANON_KEY, SUPABASE_SERVICE_ROLE_KEY: json.SERVICE_ROLE_KEY, NEXT_PUBLIC_SITE_URL: 'http://127.0.0.1:3100', NEXT_TELEMETRY_DISABLED: '1' }, stdio: 'ignore' })
  try {
    for (let i = 0; i < 60; i++) { try { const probe = await fetch('http://127.0.0.1:3100/api/health'); if (probe.status < 500) break } catch {} await new Promise((resolve) => setTimeout(resolve, 500)) }
    const afterRestart = await post('Remind me what result we were discussing.', 'seeker-local-restart', first.body.conversation_id)
    console.log(JSON.stringify({ userId, first, second, missing, trend, replay, unauthenticatedStatus: unauthenticated.status, invalidStatus: invalid.status, afterRestart, turnCount: read.data?.length ?? 0, provenance: read.data?.find((row) => row.role === 'assistant') }))
  } finally { restarted.kill() }
} finally {
  app.kill()
}
