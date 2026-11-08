import { describe, expect, it } from 'vitest';
import { IA_DESTINATIONS } from './canonical-ia';
import { publicSiteMap, WORKSPACE_ENTRIES } from './site-map';
import { PUBLIC_NAVIGATION } from './navigation-registry';

describe('canonical public site map', () => {
  it('lists only public existing destinations and excludes internal/private records', () => {
    const links = publicSiteMap().flatMap(group => group.links);
    expect(links.length).toBeGreaterThan(50);
    expect(links.every(item => item.boundary === 'public-information' && item.implementation === 'existing-source')).toBe(true);
    expect(links.some(item => item.href === '/build-control' || item.href === '/provider/patients')).toBe(false);
    expect(new Set(links.map(item => item.href)).size).toBe(links.length);
    expect(links.every(item => item.indexable === false)).toBe(true);
  });
  it('covers four products, all provider categories and eight seeker journeys', () => {
    const links = publicSiteMap().flatMap(group => group.links);
    for (const prefix of ['product-', 'provider-', 'seeker-']) {
      for (const item of IA_DESTINATIONS.filter(item => item.id.startsWith(prefix) && item.boundary === 'public-information')) {
        expect(links.some(link => link.href === item.href)).toBe(true);
      }
    }
  });
  it('preserves five existing navigation groups and adds a discoverable directory', () => {
    expect(PUBLIC_NAVIGATION.map(group => group.label)).toEqual(['Products', 'Seekers', 'Providers', 'Solutions', 'Explore']);
    expect(PUBLIC_NAVIGATION.at(-1)?.items.some(item => item.href === '/site-map')).toBe(true);
    expect(WORKSPACE_ENTRIES.find(item => item.label === 'WhatsMedi One')?.href).toContain('/login?next=');
  });
});
