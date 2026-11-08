import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import Page from './page';
it('uses the universal number for every stakeholder and keeps release status explicit', () => {
  const html = renderToStaticMarkup(<Page />);
  const destinations = [...html.matchAll(/href="(https:\/\/wa\.me\/[^\"]+)"/g)].map(match => match[1]);
  expect(destinations.length).toBeGreaterThanOrEqual(5);
  expect(destinations.every(href => href.startsWith('https://wa.me/917060112112'))).toBe(true);
  for (const label of ['For you &amp; your family', 'For healthcare providers', 'For developers &amp; integration partners', 'For MediMitra partners']) expect(html).toContain(label);
  expect(html).toContain('not connected yet');
  expect(html).toContain('does not sign you into the website');
});
