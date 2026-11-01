import { describe, expect, it } from 'vitest';
import { HEALTH_PROFILE_JOURNEYS } from './profile-journeys';
describe('shared health profile journeys', () => {
  it('keeps five guided profiles inside the common safety architecture', () => {
    expect(HEALTH_PROFILE_JOURNEYS).toHaveLength(5);
    expect(new Set(HEALTH_PROFILE_JOURNEYS.map((item) => item.slug)).size).toBe(5);
    for (const journey of HEALTH_PROFILE_JOURNEYS) {
      expect(journey.availability).toMatch(/preview|pre-launch/i);
      expect(journey.safety.length).toBeGreaterThan(20);
      expect(journey.workflow).toHaveLength(3);
    }
  });
});
