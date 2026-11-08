import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { IA_DESTINATIONS, IA_PRODUCTS, IA_WORKSPACES, IA_SOURCE_INVENTORY, PUBLIC_NAVIGATION } from './canonical-ia';
import { PROVIDER_JOURNEYS, SEEKER_JOURNEYS } from './public-catalog';

function templateMatches(template: string, href: string) {
  const path = href.split(/[?#]/)[0];
  const pattern = template.split('/').map(segment => segment.startsWith('[[...') ? '(?:.*)?' : segment.startsWith('[...') ? '.+' : segment.startsWith('[') ? '[^/]+' : segment.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('/');
  return new RegExp(`^${pattern}$`).test(path);
}

describe('canonical IA acceptance', () => {
  it('keeps exactly four products and the five approved public navigation groups', () => {
    expect(IA_PRODUCTS).toHaveLength(4);
    expect(PUBLIC_NAVIGATION.map(item => item.label)).toEqual(['Products', 'Seekers', 'Providers', 'Solutions', 'Explore']);
  });
  it('maps every registered destination to a page template without creating duplicate identities', () => {
    expect(new Set(IA_DESTINATIONS.map(item => item.id)).size).toBe(IA_DESTINATIONS.length);
    expect(new Set(IA_DESTINATIONS.map(item => item.href)).size).toBe(IA_DESTINATIONS.length);
    for (const item of IA_DESTINATIONS) {
      expect(IA_SOURCE_INVENTORY.routes.some(route => route.kind === 'page' && templateMatches(route.route, item.href)), item.href).toBe(true);
      expect(item.indexable).toBe(false);
      expect(item.purpose.length).toBeGreaterThan(10);
      expect(item.audience.length).toBeGreaterThan(0);
    }
  });
  it('contains every actionable navigation destination, including its continuation and identity links', () => {
    const registered = new Set(IA_DESTINATIONS.map(item => item.href));
    for (const group of PUBLIC_NAVIGATION) for (const link of group.items) {
      if (!link.sectionHeading) expect(registered.has(link.href.split(/[?#]/)[0]), link.href).toBe(true);
    }
    for (const item of IA_DESTINATIONS) for (const href of [...item.entryFrom, ...item.continueTo]) expect(registered.has(href), href).toBe(true);
  });
  it('preserves all eight seeker pathways and the fourteen frozen provider destinations', () => {
    expect(SEEKER_JOURNEYS).toHaveLength(8);
    expect(PROVIDER_JOURNEYS).toHaveLength(14);
    for (const [slug] of SEEKER_JOURNEYS) expect(IA_DESTINATIONS.some(item => item.href === `/seekers/${slug}`)).toBe(true);
    for (const [, , href] of PROVIDER_JOURNEYS) expect(IA_DESTINATIONS.some(item => item.href === href)).toBe(true);
  });
  it('keeps planned workspaces honest and organisational destinations outside public information', () => {
    expect(IA_WORKSPACES.seeker.map(item => item.label)).toEqual(['Ask', 'Today', 'Next', 'My Health', 'My Care', 'Family']);
    for (const areas of Object.values(IA_WORKSPACES)) for (const area of areas) {
      if (area.state === 'planned') expect(area.destinationId).toBeNull();
      if (area.destinationId) expect(IA_DESTINATIONS.some(item => item.id === area.destinationId)).toBe(true);
    }
    for (const item of IA_DESTINATIONS.filter(item => item.href === '/provider' || item.href.startsWith('/provider/'))) expect(item.boundary).toBe('authenticated-organisation');
    expect(IA_DESTINATIONS.find(item => item.href === '/build-control')?.boundary).toBe('internal-review-required');
  });
  it('retains valid source references for the full page and API inventory', () => {
    for (const route of IA_SOURCE_INVENTORY.routes) expect(existsSync(resolve(route.source)), route.source).toBe(true);
  });
  it('can export the authoritative IA without including private user data', () => {
    if (process.env.WHATSMEDI_EXPORT_IA === 'true') {
      writeFileSync('docs/execution/canonical-ia-register-20261107.json', JSON.stringify({ scope: 'IA declaration and source existence, not runtime or security acceptance', products: IA_PRODUCTS, navigation: PUBLIC_NAVIGATION, destinations: IA_DESTINATIONS, workspaces: IA_WORKSPACES, sourceInventory: IA_SOURCE_INVENTORY }, null, 2) + '\n');
    }
    expect(readFileSync('src/whatsmedi/seo/sitemap-registry.ts', 'utf8')).toContain('SITEMAP_PUBLICATION_ENABLED = false');
  });
});
