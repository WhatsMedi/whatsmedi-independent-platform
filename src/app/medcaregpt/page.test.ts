import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const source = readFileSync(resolve(process.cwd(), 'src/app/medcaregpt/page.tsx'), 'utf8')

describe('MedCareGPT landing hierarchy', () => {
  it('keeps the composer before quick actions and safety disclosure', () => {
    const composer = source.indexOf('<HomepageComposer />')
    const actions = source.indexOf('<MedCareGPTActions />')
    const disclosure = source.indexOf('The composer continues to the existing authenticated WhatsMedi workspace.')
    expect(composer).toBeGreaterThan(-1)
    expect(actions).toBeGreaterThan(composer)
    expect(disclosure).toBeGreaterThan(actions)
  })
})
