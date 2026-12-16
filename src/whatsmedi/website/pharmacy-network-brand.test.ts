import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { PHARMACY_NETWORK_BRAND } from './pharmacy-network-brand'

describe('Pharmacy Network horizontal artwork', () => {
  it('serves the identical original PNG, with the original dimensions', () => {
    const bytes = readFileSync('public' + PHARMACY_NETWORK_BRAND.horizontal)
    const original = readFileSync('apps/master-website/src/brand/v1.3/WhatsMedi_Pharmacy_Network_Horizontal.png')
    expect(bytes).toEqual(original)
    expect(bytes.subarray(0, 8).toString('hex')).toBe('89504e470d0a1a0a')
    expect(bytes.readUInt32BE(16)).toBe(PHARMACY_NETWORK_BRAND.width)
    expect(bytes.readUInt32BE(20)).toBe(PHARMACY_NETWORK_BRAND.height)
    expect(createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex')).toBe('32defc6ad14e7f5dd620872b15c045be0eefc5dd')
  })
  it('uses the shared horizontal artwork in both canonical pharmacy surfaces', () => {
    for (const path of ['src/whatsmedi/website/pharmacy-provider-page.tsx', 'src/app/pharmacy-network-preview/page.tsx']) {
      expect(readFileSync(path, 'utf8')).toContain('<PharmacyNetworkLogo />')
    }
    expect(PHARMACY_NETWORK_BRAND.askUrl).toBe('https://ask.whatsmedi.com/')
  })
})
