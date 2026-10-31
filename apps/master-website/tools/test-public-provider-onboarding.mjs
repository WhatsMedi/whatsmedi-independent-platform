import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const onboarding = readFileSync(new URL('src/partner/onboarding.html', root), 'utf8');
const runtime = readFileSync(new URL('src/wm-runtime-config.js', root), 'utf8');

assert.match(onboarding, /<script src="\/wm-runtime-config\.js"><\/script>/);
assert.match(onboarding, /<script src="\/wm-deployment-config\.js"><\/script><script src="\/wm-runtime-config\.js"><\/script>/);
assert.match(onboarding, /Continue to Secure Registration/);
assert.match(onboarding, /url\.searchParams\.set\('next','\/provider'\)/);
assert.match(onboarding, /url\.searchParams\.set\('providerType',category\)/);
assert.doesNotMatch(onboarding, /password|access[_-]?token|service_role/i);

for (const providerType of [
  'DOCTOR', 'CLINIC', 'HOSPITAL', 'PHARMACY', 'DIAGNOSTIC_LAB',
  'IMAGING_CENTRE', 'DENTIST', 'PHYSIOTHERAPIST', 'HOMECARE_AGENCY',
  'NURSING_PROVIDER', 'MENTAL_HEALTH_PROFESSIONAL', 'AMBULANCE_SERVICE',
]) {
  assert.match(runtime, new RegExp(`${providerType}:`));
}

assert.match(runtime, /Create Your WhatsMedi Digital Space/);
assert.match(runtime, /includes\(root\.location\?\.pathname\)/);
assert.match(runtime, /Secure registration revalidates it/);
assert.match(runtime, /candidate\.startsWith\('https:\/\/'\)/);
assert.match(runtime, /allowed\.includes\(candidate\)/);

console.log('public-provider-onboarding: 23 assertions passed');

