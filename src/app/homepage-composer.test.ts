import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/homepage-composer.tsx'), 'utf8')

describe('homepage composer interactions', () => {
  it('keeps More actions accessible and dismissible', () => {
    expect(source).toContain('aria-expanded={expanded}')
    expect(source).toContain('aria-controls="homepage-more-actions"')
    expect(source).toContain("window.addEventListener('keydown'")
    expect(source).toContain("document.addEventListener('pointerdown'")
    expect(source).toContain("event.key === 'Escape'")
    expect(source).toContain("{expanded ? 'Less' : 'More'}")
    expect(source).toContain('basis-full mt-2 w-full')
  })

  it('renders expanded actions in normal document flow with existing destinations', () => {
    expect(source).not.toContain('DropdownMenuContent')
    expect(source).not.toContain('position: fixed')
    expect(source).not.toContain('absolute')
    for (const [label, path] of [['Explore Health Topics', '/explore'], ['Healthcare AI', '/products/healthcare-ai-platform'], ['Pharmacy Network', '/providers/pharmacies']] as const) {
      expect(source).toContain(label)
      expect(source).toContain(`['${label}', '${path}']`)
    }
    expect(source).toContain('https://wa.me/917060112112?text=Start%20BeatNCD')
  })

  it('exposes only existing healthcare routes from the tools menu', () => {
    for (const path of ['/seekers/understand-medical-report', '/seekers/understand-symptom', '/seekers/find-care', '/seekers/family-health', '/seekers/follow-up', '/providers']) {
      expect(source).toContain(`href="${path}"`)
    }
    expect(source).toContain('authenticated, consented workspace')
  })
})
