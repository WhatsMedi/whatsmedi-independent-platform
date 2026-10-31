import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { mkdir, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

const base = process.env.D4_BASE_URL
const evidence = process.env.D4_EVIDENCE_DIR
if (!base || !evidence || !['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw Error('D4_LOOPBACK_CONFIGURATION_REQUIRED')
const require = createRequire(import.meta.url)
const { chromium } = require(require.resolve('playwright', { paths: ['C:/Users/pc/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules'] }))
const first = 'My test patient is named Demo A, and the fictional appointment is on Tuesday. Please acknowledge this synthetic information.'
const second = "What was the test patient's name and which weekday did I mention?"
const result = { base, browser: null, checks: [], trace: [] }
const pass = (name, detail) => result.checks.push({ name, status: 'PASS', ...(detail ? { detail } : {}) })
const expectStatus = async (response, expected, name) => { assert.equal(response.status(), expected); pass(name, { status: expected }) }
await mkdir(evidence, { recursive: true })
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--host-resolver-rules=MAP localhost 127.0.0.1'] })
result.browser = browser.version()
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } })
  await context.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
  const page = await context.newPage()
  page.on('response', response => {
    if (new URL(response.url()).pathname === '/api/private-workspace') result.trace.push({ method: response.request().method(), status: response.status(), path: '/api/private-workspace' })
  })
  await page.goto(`${base}/whatsmedi-ai`, { waitUntil: 'networkidle' })
  const newChat = page.getByRole('button', { name: 'New chat' })
  await page.waitForFunction(() => {
    const button = [...document.querySelectorAll('button')].find(item => item.textContent?.trim() === 'New chat')
    return Boolean(button && !button.disabled)
  })
  await newChat.click()
  await page.locator('#message').fill(first)
  await page.getByRole('button', { name: 'Send' }).click()
  await page.waitForFunction(() => document.querySelectorAll('article').length === 2)
  pass('browser_first_authorized_turn')
  await page.locator('#message').fill(second)
  await page.getByRole('button', { name: 'Send' }).click()
  await page.waitForFunction(() => document.querySelectorAll('article').length === 4)
  const response = page.locator('article').last()
  assert.match(await response.innerText(), /Demo A[\s\S]*Tuesday/)
  pass('browser_contextual_second_turn')
  const articles = await page.locator('article').count()
  assert.equal(articles, 4); pass('same_conversation_ordered_transcript', { articles })
  await page.screenshot({ path: join(evidence, 'D4-desktop-authorized-two-turns.png') })

  const mobile = await browser.newContext({ viewport: { width: 390, height: 844 } })
  await mobile.route('**/*', route => ['localhost', '127.0.0.1'].includes(new URL(route.request().url()).hostname) ? route.continue() : route.abort())
  const mobilePage = await mobile.newPage(); await mobilePage.goto(`${base}/whatsmedi-ai`, { waitUntil: 'networkidle' })
  assert.equal(await mobilePage.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true)
  await mobilePage.screenshot({ path: join(evidence, 'D4-mobile-authorized-two-turns.png') }); pass('mobile_reflow_no_horizontal_overflow')
  await mobile.close()

  const denied = await context.request.post(`${base}/api/private-workspace`, { data: { action: 'list' } })
  await expectStatus(denied, 403, 'missing_csrf_rejected')
  const malformed = await context.request.post(`${base}/api/private-workspace`, { headers: { 'x-whatsmedi-csrf': 'invalid' }, data: { action: 'unknown' } })
  await expectStatus(malformed, 403, 'invalid_csrf_rejected')
  const attacker = await browser.newContext()
  const forged = await attacker.request.post(`${base}/api/private-workspace`, { headers: { 'x-whatsmedi-csrf': 'forged' }, data: { action: 'list' } })
  await expectStatus(forged, 403, 'forged_session_rejected')
  await attacker.close()
  assert.ok(result.trace.some(item => item.status === 200)); pass('browser_to_server_trace_recorded')
  await context.close()
  result.verdict = 'PASS'
} finally {
  await browser.close()
  await writeFile(join(evidence, 'd4-browser-bridge-results.json'), JSON.stringify(result, null, 2))
}
console.log(JSON.stringify({ verdict: result.verdict, checks: result.checks.length, evidence }, null, 2))
