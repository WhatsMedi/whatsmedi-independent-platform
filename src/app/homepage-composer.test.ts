import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/homepage-composer.tsx'), 'utf8')

describe('homepage composer interactions', () => {
  it('keeps More actions accessible and dismissible', () => {
    expect(source).toContain('aria-haspopup="menu"')
    expect(source).toContain('role="menu"')
    expect(source).toContain("event.key === 'Escape'")
    expect(source).toContain("window.addEventListener('pointerdown'")
    expect(source).toContain('role="menuitem"')
  })

  it('exposes only existing healthcare routes from the tools menu', () => {
    for (const path of ['/seekers/understand-medical-report', '/seekers/understand-symptom', '/seekers/find-care', '/seekers/family-health', '/seekers/follow-up', '/providers']) {
      expect(source).toContain(`href="${path}"`)
    }
    expect(source).toContain('authenticated, consented workspace')
  })
})
