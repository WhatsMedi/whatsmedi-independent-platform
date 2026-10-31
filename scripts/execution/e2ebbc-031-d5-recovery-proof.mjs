import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.D5_BASE_URL
const evidence = process.env.D5_EVIDENCE_DIR
const statePath = process.env.D5_STATE_PATH
const checkpointPath = process.env.D5_CHECKPOINT_PATH
const phase = process.env.D5_PHASE
const store = process.env.D5_WORKSPACE_STORE
if (!base || !evidence || !statePath || !checkpointPath || !['before', 'after'].includes(phase) || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw Error('D5_LOOPBACK_CONFIGURATION_REQUIRED')
const require = createRequire(import.meta.url)
const { chromium } = require(require.resolve('playwright', { paths: ['C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'] }))
const first = 'My test patient is named Demo A, and the fictional appointment is on Tuesday. Please acknowledge this synthetic information.'
const second = "What was the test patient's name and which weekday did I mention?"
const result = { phase, checks: [], trace: [] }
const pass = (name, detail) => result.checks.push({ name, status: 'PASS', ...(detail ? { detail } : {}) })
const csrf = async context => (await context.cookies(base)).find(cookie => cookie.name === 'wm_private_csrf')?.value ?? ''
const api = async (context, body, token) => context.request.post(`${base}/api/private-workspace`, { headers: (token ?? await csrf(context)) ? { 'x-whatsmedi-csrf': token ?? await csrf(context) } : {}, data: body })
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] })
try {
  const context = await browser.newContext(phase === 'after' ? { storageState: statePath, viewport: { width: 1440, height: 900 } } : { viewport: { width: 1440, height: 900 } })
  await context.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('response', response => { if (new URL(response.url()).pathname === '/api/private-workspace') result.trace.push({ method: response.request().method(), status: response.status() }) })
  await page.goto(`${base}/whatsmedi-ai`, { waitUntil: 'networkidle' })
  if (phase === 'before') {
    await page.waitForFunction(() => { const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === 'New chat'); return Boolean(button && !button.disabled) })
    await page.getByRole('button', { name: 'New chat' }).click()
    await page.locator('#message').fill(first); await page.getByRole('button', { name: 'Send' }).click(); await page.waitForFunction(() => document.querySelectorAll('article').length === 2)
    await page.locator('#message').fill(second); await page.getByRole('button', { name: 'Send' }).click(); await page.waitForFunction(() => document.querySelectorAll('article').length === 4)
    assert.match(await page.locator('article').last().innerText(), /Demo A[\s\S]*Tuesday/); pass('authorized_contextual_two_turns')
    const conversations = await (await api(context, { action: 'list' })).json(); const conversationId = conversations.conversations[0]?.id
    assert.ok(conversationId); await writeFile(checkpointPath, JSON.stringify({ conversationId }, null, 2)); await context.storageState({ path: statePath })
    await page.reload({ waitUntil: 'networkidle' }); await page.waitForFunction(() => document.querySelectorAll('article').length === 4); assert.match(await page.locator('article').last().innerText(), /Demo A[\s\S]*Tuesday/); pass('browser_refresh_authorized_history')
    await page.screenshot({ path: join(evidence, 'D5-before-restart-transcript.png') })
  } else {
    const checkpoint = JSON.parse(await readFile(checkpointPath, 'utf8'))
    await page.waitForFunction(() => document.querySelectorAll('article').length === 4)
    const history = await (await api(context, { action: 'get', conversationId: checkpoint.conversationId })).json()
    assert.equal(history.conversation.id, checkpoint.conversationId); assert.deepEqual(history.conversation.messages.map(message => message.role), ['user', 'assistant', 'user', 'assistant']); assert.match(history.conversation.messages.at(-1).content, /Demo A[\s\S]*Tuesday/); pass('service_restart_durable_history', { conversationId: checkpoint.conversationId })
    await page.screenshot({ path: join(evidence, 'D5-after-restart-transcript.png') })
    const foreign = await browser.newContext(); await foreign.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort()); const foreignPage = await foreign.newPage(); await foreignPage.goto(`${base}/whatsmedi-ai`, { waitUntil: 'networkidle' }); await foreignPage.waitForFunction(() => document.querySelectorAll('button').length > 0)
    const denied = await api(foreign, { action: 'get', conversationId: checkpoint.conversationId }); assert.equal(denied.status(), 404); pass('foreign_session_history_denied'); await foreign.close()
    const revoke = await api(context, { action: 'revoke' }); assert.equal(revoke.status(), 200); const revoked = await api(context, { action: 'get', conversationId: checkpoint.conversationId }); assert.equal(revoked.status(), 403); pass('revoked_consent_history_denied')
    if (store) { await writeFile(store, '{corrupt'); const corrupt = await api(context, { action: 'list' }); assert.equal(corrupt.status(), 403); pass('corrupt_persisted_state_fails_closed') }
  }
  result.verdict = 'PASS'
} finally { await browser.close(); await writeFile(join(evidence, `d5-${phase}-results.json`), JSON.stringify(result, null, 2)) }
console.log(JSON.stringify({ phase, verdict: result.verdict, checks: result.checks.length }, null, 2))
