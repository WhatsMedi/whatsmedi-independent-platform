import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import path from 'node:path'
import Icon from '@/app/icon'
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

  it('serves the approved icon derivative verbatim without generating a replacement', async () => {
    const iconSource = readFileSync(path.join(process.cwd(), 'src', 'app', 'icon.tsx'), 'utf8')
    expect(iconSource).not.toContain('#7c3aed')
    expect(iconSource).toContain('WHATSMEDI_BRAND_ASSETS.faviconSymbol')
    expect(iconSource).not.toContain('ImageResponse')
    const response = await Icon()
    expect(response.headers.get('Content-Type')).toBe('image/png')
    expect(Buffer.from(await response.arrayBuffer())).toEqual(readFileSync(path.join(process.cwd(), 'public', WHATSMEDI_BRAND_ASSETS.faviconSymbol)))
  })

  it('rejects the obsolete green-only master from active logo surfaces', () => {
    const sourceRoots = [
      path.join(process.cwd(), 'src', 'app'),
      path.join(process.cwd(), 'src', 'components'),
      path.join(process.cwd(), 'src', 'whatsmedi'),
    ]
    const source = sourceRoots.flatMap((root) => {
      const entries = readdirSync(root, { recursive: true, encoding: 'utf8' }) as string[]
      return entries.filter((entry) => /\.(tsx?|jsx?)$/.test(entry) && !/\.(test|spec)\./.test(entry)).map((entry) => readFileSync(path.join(root, entry), 'utf8'))
    }).join('\n')
    expect(source).not.toContain('/brand/whatsmedi-founder-logo.jpeg')
    expect(source).toContain('WHATSMEDI_BRAND_ASSETS.websiteLight')
  })

  it('keeps the full approved lockup proportionate inside the public header', () => {
    const header = readFileSync(path.join(process.cwd(), 'src', 'whatsmedi', 'website', 'public-header.tsx'), 'utf8')
    const globalStyles = readFileSync(path.join(process.cwd(), 'src', 'app', 'globals.css'), 'utf8')

    expect(header).toContain('width={1380}')
    expect(header).toContain('height={893}')
    expect(header).toContain('w-[74px]')
    expect(header).toContain('sm:w-[87px]')
    expect(header).toContain('max-h-[3.5rem]')
    expect(header).toContain('object-contain')
    expect(globalStyles).toContain('width: auto;')
    expect(globalStyles).not.toContain('width: 220px;')
    expect(globalStyles).not.toContain('width: 180px;')
  })
})
