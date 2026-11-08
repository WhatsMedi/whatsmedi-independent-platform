import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/homepage-composer.tsx'), 'utf8')

describe('homepage composer interactions', () => {
  it('keeps More actions accessible and dismissible', () => {
    expect(source).toContain('aria-expanded={expanded}')
    expect(source).toContain('aria-controls="homepage-more-actions"')
    expect(source).toContain("window.addEventListener('keydown'")
    expect(source).toContain("event.key === 'Escape'")
    expect(source).toContain('{expanded && <div id="homepage-more-actions"')
    expect(source).toContain("{expanded ? 'Less' : 'More'}")
  })

  it('preserves the current healthcare actions and returns focus on Escape', () => {
    for (const label of ['Find Care', 'Health Check', 'Family Health', 'Pharmacy Network']) expect(source).toContain(label)
    expect(source).toContain('ref={moreButtonRef}')
    expect(source).toContain('moreButtonRef.current?.focus()')
    expect(source).not.toContain('position: fixed')
  })

  it('exposes only existing healthcare routes from the tools menu', () => {
    for (const path of ['/seekers/understand-medical-report', '/seekers/understand-symptom', '/seekers/find-care', '/seekers/family-health', '/seekers/follow-up', '/providers']) {
      expect(source).toContain(`href="${path}"`)
    }
    expect(source).toContain('authenticated, consented workspace')
  })
})
