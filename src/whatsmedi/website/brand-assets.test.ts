import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import { WHATSMEDI_BRAND_ASSETS } from './brand-assets'

describe('WhatsMedi brand lock', () => {
  it('pins the founder-approved master checksum and all required derivatives', () => {
    const root = process.cwd()
    const master = path.join(root, 'public', WHATSMEDI_BRAND_ASSETS.master.replace(/^\//, ''))
    expect(existsSync(master)).toBe(true)
    expect(createHash('sha256').update(readFileSync(master)).digest('hex').toUpperCase()).toBe(WHATSMEDI_BRAND_ASSETS.checksumSha256)
    for (const asset of [WHATSMEDI_BRAND_ASSETS.favicon, WHATSMEDI_BRAND_ASSETS.appleTouchIcon, WHATSMEDI_BRAND_ASSETS.icon192, WHATSMEDI_BRAND_ASSETS.icon512, WHATSMEDI_BRAND_ASSETS.openGraph, WHATSMEDI_BRAND_ASSETS.manifest]) {
      expect(existsSync(path.join(root, 'public', asset.replace(/^\//, '')))).toBe(true)
    }
  })

  it('does not retain the former generated purple icon implementation', () => {
    const iconSource = readFileSync(path.join(process.cwd(), 'src', 'app', 'icon.tsx'), 'utf8')
    expect(iconSource).not.toContain('#7c3aed')
    expect(iconSource).toContain("icon-512x512.png")
  })
})
