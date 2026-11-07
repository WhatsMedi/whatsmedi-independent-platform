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
    expect(source).toContain('Find Care')
    expect(source).toContain('Health Check')
    expect(source).toContain('Family Health')
    expect(source).toContain('Pharmacy Network')
  })

  it('preserves the primary actions and visible focus treatment', () => {
    for (const label of ['Ask WhatsMedi', 'Understand Reports', 'For Providers', 'MedCareGPT']) expect(source).toContain(label)
    expect(actions).toContain('focus:ring-2')
    expect(actions).toContain('focus:ring-teal-600/30')
  })
})
