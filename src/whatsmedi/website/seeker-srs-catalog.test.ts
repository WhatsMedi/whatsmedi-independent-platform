import { describe, expect, it } from 'vitest'
import { SEEKER_NAV_HEADS, SEEKER_SERVICE_HEADS, SEEKER_DELIVERY_MODES } from './seeker-srs-catalog'

describe('SSRS-01 public seeker catalogue', () => {
  it('preserves six locked seeker workspace destinations', () => {
    expect(SEEKER_NAV_HEADS).toEqual(['Ask', 'Today', 'Next', 'My Health', 'My Care', 'Family'])
  })

  it('exposes the complete sixteen-head seeker scope exactly once', () => {
    expect(SEEKER_SERVICE_HEADS).toHaveLength(16)
    expect(SEEKER_SERVICE_HEADS.map(item => item.id)).toEqual(
      Array.from({ length: 16 }, (_, i) => `SVC-${String(i + 1).padStart(2, '0')}`),
    )
    for (const service of SEEKER_SERVICE_HEADS) {
      expect(service.title.length).toBeGreaterThan(5)
      expect(service.summary.length).toBeGreaterThan(10)
      expect(SEEKER_NAV_HEADS).toContain(service.lead)
    }
  })

  it('keeps the five delivery modes separate from provider tiers', () => {
    expect(SEEKER_DELIVERY_MODES.map(item => item.id)).toEqual(['DM-01', 'DM-02', 'DM-03', 'DM-04', 'DM-05'])
    expect(SEEKER_DELIVERY_MODES[4].summary).toContain('independently approved')
  })
})
