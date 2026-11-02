import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/homepage-composer.tsx'), 'utf8')

describe('homepage composer interactions', () => {
  it('keeps More actions accessible and dismissible', () => {
    expect(source).toContain('aria-expanded={false}')
    expect(source).toContain('aria-controls="homepage-more-action"')
    expect(source).toContain("window.addEventListener('keydown'")
    expect(source).toContain("event.key === 'Escape'")
    expect(source).toContain("{expanded && <Link id=\"homepage-more-action\"")
    expect(source).not.toContain("'Less'")
  })

  it('replaces More inline with the next approved action without a panel', () => {
    expect(source).not.toContain('DropdownMenuContent')
    expect(source).not.toContain('homepage-more-actions')
    expect(source).not.toContain('position: fixed')
    expect(source).not.toContain('absolute')
    expect(source).toContain("const inlineMoreAction = ['Explore Health Topics', '/explore']")
    expect(source).toContain('href={inlineMoreAction[1]}')
    expect(source).toContain('{inlineMoreAction[0]}')
  })

  it('exposes only existing healthcare routes from the tools menu', () => {
    for (const path of ['/seekers/understand-medical-report', '/seekers/understand-symptom', '/seekers/find-care', '/seekers/family-health', '/seekers/follow-up', '/providers']) {
      expect(source).toContain(`href="${path}"`)
    }
    expect(source).toContain('authenticated, consented workspace')
  })
})
