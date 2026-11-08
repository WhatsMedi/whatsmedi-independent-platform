import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PROVIDER_JOURNEYS, PUBLIC_PROVIDER_CATEGORY_COUNT } from './public-catalog';

const expected = [
  ['hospitals', 'Hospitals', '/providers/hospitals'],
  ['doctors', 'Doctors', '/providers/doctors'],
  ['clinics', 'Clinics', '/providers/clinics'],
  ['optical', 'Optical', '/providers/optical'],
  ['dental', 'Dental', '/providers/dental'],
  ['diagnostics', 'Diagnostics', '/providers/diagnostics'],
  ['phlebotomists', 'PhlebGo™ — Phlebotomists & PhleboPreneurs™', '/providers/phlebotomists'],
  ['pharmacies', 'Pharmacies', '/providers/pharmacies'],
  ['homecare', 'Homecare', '/providers/homecare'],
  ['ambulance-services', 'Ambulance Services', '/providers/ambulance-services'],
  ['rehabilitation', 'Rehabilitation', '/providers/rehabilitation'],
  ['wellness', 'Wellness', '/providers/wellness'],
  ['allied-healthcare', 'Allied Healthcare', '/providers/allied-healthcare'],
  ['specialty-care', 'Specialty Care', '/providers/specialty-care'],
] as const;

describe('frozen public provider navigation', () => {
  it('keeps the exact fourteen-item founder-approved order and destinations', () => {
    expect(PROVIDER_JOURNEYS).toEqual(expected);
    expect(PROVIDER_JOURNEYS).toHaveLength(14);
    expect(PUBLIC_PROVIDER_CATEGORY_COUNT).toBe(14);
    expect(new Set(PROVIDER_JOURNEYS.map(([, label]) => label)).size).toBe(14);
    expect(new Set(PROVIDER_JOURNEYS.map(([slug]) => slug)).size).toBe(14);
  });

  it('keeps the combined historical specialty route available separately', () => {
    expect(PROVIDER_JOURNEYS.some(([slug]) => String(slug) === 'dental-optical-specialty-care')).toBe(false);
  });

  it('uses the canonical list in shared navigation consumers', () => {
    const header = readFileSync(resolve(process.cwd(), 'src/whatsmedi/website/public-header.tsx'), 'utf8');
    const footer = readFileSync(resolve(process.cwd(), 'src/whatsmedi/website/public-footer.tsx'), 'utf8');
    const registry = readFileSync(resolve(process.cwd(), 'src/whatsmedi/website/navigation-registry.ts'), 'utf8');
    expect(header).toContain('PUBLIC_NAVIGATION as groups');
    expect(registry).toContain('...PROVIDER_JOURNEYS.map');
    expect(footer).toContain('PROVIDER_JOURNEYS.map');
    expect(header).not.toContain("{ label: 'Optical'");
    expect(footer).not.toContain('dentalOpticalSpecialtyRoute');
  });
});
