import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

describe('homepage More actions', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/app/homepage-composer.tsx'), 'utf8')
  const actions = source.slice(source.indexOf('export function HomepageActions'), source.indexOf('export function HomepageComposer'))

  it('keeps More in the initial compact action row', () => {
    expect(actions).toContain("{expanded ? 'Less' : 'More'}")
    expect(actions).toContain('aria-expanded={expanded}')
    expect(actions).toContain('aria-controls="homepage-more-actions"')
    expect(actions).toContain('type="button"')
  })

  it('keeps additional actions hidden until the client toggles expansion', () => {
    expect(actions).toContain('{expanded && <div id="homepage-more-actions"')
    expect(actions).toContain("setExpanded((value) => !value)")
    expect(source).toContain('Find healthcare')
    expect(source).toContain('Take a Health Check')
    expect(source).toContain('Manage Family Health')
    expect(source).toContain('Follow Up & Stay Connected')
  })

  it('preserves the primary actions and visible focus treatment', () => {
    for (const label of ['Understand a report', 'Check symptoms', 'Improve my health', 'Find healthcare']) expect(source).toContain(label)
    expect(actions).toContain('focus:ring-2')
    expect(actions).toContain('focus:ring-teal-600/30')
  })
  it('does not advertise the provider trial in the seeker hero', () => {
    expect(actions).not.toContain('FoundingProviderOffer')
    expect(actions).not.toContain('For Providers')
    expect(actions).not.toContain('MedCareGPT')
    const primary = source.slice(source.indexOf('const primaryActions ='), source.indexOf('const additionalActions ='))
    expect(primary).toContain("['Find healthcare', '/seekers/find-care']")
    expect(actions).toContain('primaryActions.map')
  })
})
