import { describe, expect, it } from 'vitest'
import { PHARMACY_PAGE_REGISTRY, pharmacyPage } from './page-registry'

describe('canonical Pharmacy page registry', () => {
  it('has unique classified routes', () => {
    const paths = PHARMACY_PAGE_REGISTRY.map((entry) => entry.path)
    expect(new Set(paths).size).toBe(paths.length)
    for (const entry of PHARMACY_PAGE_REGISTRY) {
      expect(entry.audience).toBeTruthy(); expect(entry.auth).toBeTruthy(); expect(entry.implementation).toBeTruthy()
    }
  })
  it('contains canonical public, seeker and provider anchors', () => {
    expect(pharmacyPage('/providers/pharmacies')?.audience).toBe('public')
    expect(pharmacyPage('/pharmacy/request')?.audience).toBe('seeker')
    expect(pharmacyPage('/provider/pharmacy')?.auth).toBe('provider')
  })
  it('covers the master delivery route families without crossing auth boundaries', () => {
    for (const path of ['/providers/pharmacies/find', '/providers/pharmacies/partners', '/providers/pharmacies/trust']) {
      expect(pharmacyPage(path)?.audience).toBe('public')
      expect(pharmacyPage(path)?.auth).toBe('none')
    }
    for (const path of ['/pharmacy/marketplace', '/pharmacy/prescription/upload', '/pharmacy/orders', '/pharmacy/refill']) {
      expect(pharmacyPage(path)?.audience).toBe('seeker')
      expect(pharmacyPage(path)?.auth).toBe('seeker')
    }
    for (const path of ['/provider/pharmacy/requests', '/provider/pharmacy/fulfilment', '/provider/pharmacy/customers', '/provider/pharmacy/value']) {
      expect(pharmacyPage(path)?.audience).toBe('provider')
      expect(pharmacyPage(path)?.auth).toBe('provider')
    }
  })
})
