import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/medcaregpt/medcaregpt-actions.tsx'), 'utf8')

describe('MedCareGPT inline actions', () => {
  it('keeps the initial five-chip state and replaces only More', () => {
    for (const [label, path] of [
      ['Ask MedCareGPT', '/whatsmedi-ai'],
      ['Understand Reports', '/seekers/understand-medical-report'],
      ['Symptoms', '/seekers/understand-symptom'],
      ['Find Care', '/seekers/find-care'],
    ] as const) {
      expect(source).toContain(`['${label}', '${path}']`)
    }
    expect(source).toContain("const inlineMoreAction = ['Explore Health Topics', '/explore']")
    expect(source).toContain('aria-controls="medcaregpt-more-action"')
    expect(source).toContain('{expanded && <Link id="medcaregpt-more-action"')
    expect(source).not.toContain('DropdownMenu')
    expect(source).not.toContain('absolute')
    expect(source).not.toContain('fixed')
  })

  it('supports keyboard dismissal and focus restoration', () => {
    expect(source).toContain("event.key === 'Escape'")
    expect(source).toContain("window.requestAnimationFrame(() => moreButtonRef.current?.focus())")
  })
})
