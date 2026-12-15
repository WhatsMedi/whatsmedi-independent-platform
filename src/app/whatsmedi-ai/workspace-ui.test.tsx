import React from 'react';
import { describe, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { writeFileSync } from 'node:fs';
import Workspace from './page';
vi.stubGlobal('React', React);
describe('seeker workspace first-render UI', () => {
  it('keeps synthetic scope explicit, preserves identity and does not display invented records', () => {
    const html = renderToStaticMarkup(<Workspace />);
    expect(html).toContain('WhatsMedi™ Health Assistant');
    expect(html).toContain('Synthetic preview');
    expect(html).toContain('Personal health records are not connected');
    expect(html).toContain('My Health');
    expect(html).toContain('My Care');
    expect(html).toContain('Planned');
    expect(html).toContain('Attachments and voice are not available');
    expect(html).not.toContain('Booking confirmed');
    expect(html).not.toContain('Demo A · patient');
    if (process.env.WHATSMEDI_UI_QA_PATH) writeFileSync(process.env.WHATSMEDI_UI_QA_PATH, '<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><link rel="stylesheet" href="/styles.css"><title>WhatsMedi workspace UI QA</title></head><body>'+html+'</body></html>');
  });
  it('shows real seeker journey links and honest contextual navigation without invented clinical data', () => {
    const html = renderToStaticMarkup(<Workspace />);
    expect(html).toContain('Explore seeker journeys');
    expect(html).toContain('/seekers/understand-medical-report');
    expect(html).toContain('/seekers/understand-symptom');
    expect(html).toContain('/seekers/healthier-habits');
    expect(html).toContain('/seekers/find-care');
    expect(html).toContain('Your health, in context');
    expect(html).toContain('My Health Circle™');
    expect(html).toContain('Planned family and trusted care-team permissions');
    expect(html).toContain('This synthetic preview does not access personal records');
    expect(html).not.toContain('Booking confirmed');
    expect(html).not.toContain('Report uploaded yesterday');
  });
  it('provides labelled navigation and composer with initially disabled actions', () => {
    const html = renderToStaticMarkup(<Workspace />);
    expect(html).toContain('Skip to workspace');
    expect(html).toContain('aria-label="Health workspace"');
    expect(html).toContain('Search conversations');
    expect(html).toContain('aria-label="Send approved fictional message"');
    expect(html).toContain('type="checkbox"');
    expect(html).toMatch(/<textarea[^>]*disabled/);
    expect(html).toMatch(/<button[^>]*disabled[^>]*>Connect private preview/);
  });
});
