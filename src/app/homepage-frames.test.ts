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
    expect(source.slice(products)).toContain('aria-label="Four core WhatsMedi products"');
    expect(source.slice(products).match(/<article /g)?.length).toBe(4);
  });
});
