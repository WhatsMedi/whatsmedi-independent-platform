import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PLG_JOURNEYS, PUBLIC_UTILITY_LINKS } from './plg-contract';
import { PlgJourney } from './plg-journey';
import PricingPage from '@/app/pricing/page';
import StatusPage from '@/app/status/page';

vi.stubGlobal('React', React);

describe('canonical public PLG entry integration', () => {
  it('connects both acquisition paths to existing entries without granting access', () => {
    for (const audience of ['seeker', 'provider'] as const) {
      const html = renderToStaticMarkup(<PlgJourney audience={audience} />);
      expect(html).toContain(PLG_JOURNEYS[audience].entry.href);
      expect(html).toContain('<ol');
      expect(html).not.toContain('<form');
    }
    expect(PLG_JOURNEYS.provider.entry.href).toBe('/signup?role=provider');
    expect(PLG_JOURNEYS.seeker.entry.href).toBe('/whatsmedi-ai');
  });

  it('every added utility destination resolves to a real page and stays unindexed', () => {
    for (const { href } of PUBLIC_UTILITY_LINKS) {
      const path = resolve('src/app', href.slice(1), 'page.tsx');
      expect(existsSync(path), href).toBe(true);
      expect(readFileSync(path, 'utf8')).toContain('index: false, follow: false');
    }
  });

  it('does not offer an unimplemented paid checkout or reserve a founding place', () => {
    const html = renderToStaticMarkup(<PricingPage />);
    expect(html).toContain('id="seekers"');
    expect(html).toContain('id="providers"');
    expect(html).toContain('Signup alone does not start the trial');
    expect(html).toContain('a trial does not reserve a founding place');
    expect(html).not.toContain('/checkout');
    expect(html).not.toContain('Buy now');
  });

  it('distinguishes public release information from live operational monitoring', () => {
    const html = renderToStaticMarkup(<StatusPage />);
    expect(html).toContain('not a real-time uptime monitor');
    expect(html.toLowerCase()).toContain('restricted');
    expect(html).not.toContain('All systems operational');
  });
});
