import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

describe('homepage three-frame structure', () => {
  const source = readFileSync(resolve(process.cwd(), 'src/app/page.tsx'), 'utf8');
  it('renders Hero, MedCareGPT and four products as consecutive sibling frames', () => {
    const hero = source.indexOf('id="homepage-frame-01-hero"');
    const intelligence = source.indexOf('id="homepage-frame-02-medcaregpt"');
    const products = source.indexOf('id="homepage-frame-03-products"');
    expect(hero).toBeGreaterThan(-1);
    expect(intelligence).toBeGreaterThan(hero);
    expect(products).toBeGreaterThan(intelligence);
    expect(source.slice(hero, intelligence)).not.toContain('homepage-frame-02-medcaregpt');
    expect(source.slice(intelligence, products)).not.toContain('homepage-frame-03-products');
    const productsEnd = source.indexOf('id="homepage-section-04-seeker-journeys"');
    const productsFrame = source.slice(products, productsEnd);
    expect(productsFrame).toContain('aria-label="Four core WhatsMedi products"');
    expect(productsFrame.match(/<article /g)?.length).toBe(4);
  });

  it('keeps the approved post-product homepage sections in exact order', () => {
    const sections = [
      'homepage-section-04-seeker-journeys',
      'homepage-section-05-ai-actions',
      'homepage-section-06-health-context',
      'homepage-section-07-carenetwork',
      'homepage-section-08-providers',
      'homepage-section-09-actions',
      'homepage-section-10-family-health',
      'homepage-section-11-relationships',
      'homepage-section-12-journey-cta',
    ].map((id) => source.indexOf(`id="${id}"`));
    expect(sections.every((position) => position >= 0)).toBe(true);
    expect(sections).toEqual([...sections].sort((a, b) => a - b));
    expect(source).toContain('Start on WhatsApp');
    expect(source).toContain('Continue on Secure Web');
  });

  it('keeps the AI conversation illustration distinct from the governed action lifecycle', () => {
    const ai = source.slice(source.indexOf('id="homepage-section-05-ai-actions"'), source.indexOf('id="homepage-section-06-health-context"'));
    const actions = source.slice(source.indexOf('id="homepage-section-09-actions"'), source.indexOf('id="homepage-section-10-family-health"'));
    expect(ai).toContain('Illustrative conversation');
    expect(ai).toContain('NOT SUBMITTED');
    expect(actions).toContain('Synthetic lifecycle example');
    expect(actions).toContain('Request pending');
    expect(actions).not.toContain('Illustrative conversation');
  });

  it('uses canonical provider destinations in CareNetwork and audience-specific final CTAs', () => {
    const care = source.slice(source.indexOf('id="homepage-section-07-carenetwork"'), source.indexOf('id="homepage-section-08-providers"'));
    expect(care).toContain('PROVIDER_JOURNEYS.slice(0, 7)');
    expect(care).toContain('href={href}');
    expect(care).not.toContain('href="/providers" className="rounded-xl border');
    const closing = source.slice(source.indexOf('id="homepage-section-12-journey-cta"'));
    expect(closing).toContain('For seekers');
    expect(closing).toContain('For providers');
    expect(closing).toContain('buildWhatsAppHandoff("provider")');
    expect(closing).toContain('/signup?role=provider');
  });

  it('uses one responsive min-height token for all twelve homepage sections', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/app/globals.css'), 'utf8');
    expect(css).toContain('--homepage-frame-min-height');
    expect(css).toContain('[data-homepage-frame]');
    expect(css).toContain('[data-homepage-section]');
    expect(css).toContain('100svh');
    const sectionCount = (source.match(/data-homepage-(?:frame|section)=/g) ?? []).length;
    expect(sectionCount).toBe(12);
  });
});
