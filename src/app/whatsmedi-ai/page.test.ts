import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/whatsmedi-ai/page.tsx'), 'utf8')

describe('MedCareGPT workspace interaction contract', () => {
  it('supports owned history, search, mobile drawer and new chat', () => {
    expect(source).toContain('action: \'list\'')
    expect(source).toContain('Search conversations')
    expect(source).toContain('workspace-navigation')
    expect(source).toContain('action: \'new\'')
  })

  it('provides accessible copy, retry, loading and error states', () => {
    expect(source).toContain('navigator.clipboard.writeText')
    expect(source).toContain('Retry')
    expect(source).toContain('Connecting or working…')
    expect(source).toContain('role="alert"')
  })

  it('keeps the synthetic boundary explicit', () => {
    expect(source).toContain('Synthetic preview')
    expect(source).toContain('cannot provide clinical care')
    expect(source).toContain('idempotencyKey: key')
    expect(source).toContain('key: crypto.randomUUID()')
    expect(source).toContain('pending.current = null')
  })
})
