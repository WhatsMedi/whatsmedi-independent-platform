import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const source = readFileSync(new URL('../src/wm-runtime-config.js', import.meta.url), 'utf8');
const deploymentSource = readFileSync(new URL('../src/wm-deployment-config.js', import.meta.url), 'utf8');
const window = { location: { origin: 'https://www.whatsmedi.example' } };
vm.runInNewContext(source, { window, URL });
const resolve = window.WhatsMediResolveWacrmOrigin;

assert.equal(resolve(window.WhatsMediRuntimeConfig, 'https://www.whatsmedi.example'), null);
assert.equal(resolve({}, 'https://www.whatsmedi.example'), null);
assert.equal(resolve({ wacrmOrigin: 'http://unsafe.example', allowedWacrmOrigins: ['http://unsafe.example'] }, 'https://www.whatsmedi.example'), null);
assert.equal(resolve({ wacrmOrigin: 'https://app.example', allowedWacrmOrigins: ['https://other.example'] }, 'https://www.whatsmedi.example'), null);
assert.equal(resolve({ wacrmOrigin: 'https://app.example/path', allowedWacrmOrigins: ['https://app.example/path'] }, 'https://www.whatsmedi.example'), null);
assert.equal(resolve({ wacrmOrigin: 'https://app.example', allowedWacrmOrigins: ['https://app.example'] }, 'https://www.whatsmedi.example'), 'https://app.example');
assert.equal(resolve({ wacrmOrigin: 'https://untrusted.example', allowedWacrmOrigins: ['https://untrusted.example'] }, 'http://127.0.0.1:3010'), 'http://localhost:3111');
const localWindow = { location: { origin: 'http://127.0.0.1:3010' } };
vm.runInNewContext(source, { window: localWindow, URL });
assert.equal(localWindow.WHATSMEDI_WACRM_ORIGIN, 'http://localhost:3111');

const configuredWindow = {
  location: { origin: 'https://www.whatsmedi.example' },
};
const defaultConfiguredWindow = {
  location: { origin: 'https://www.whatsmedi.example' },
};
vm.runInNewContext(deploymentSource, { window: defaultConfiguredWindow });
vm.runInNewContext(source, { window: defaultConfiguredWindow, URL });
assert.equal(defaultConfiguredWindow.WHATSMEDI_WACRM_ORIGIN, null);

vm.runInNewContext(
  deploymentSource
    .replace('wacrmOrigin: null', "wacrmOrigin: 'https://app.whatsmedi.example'")
    .replace(
      'allowedWacrmOrigins: Object.freeze([])',
      "allowedWacrmOrigins: Object.freeze(['https://app.whatsmedi.example'])"
    ),
  { window: configuredWindow }
);
vm.runInNewContext(source, { window: configuredWindow, URL });
assert.equal(
  configuredWindow.WHATSMEDI_WACRM_ORIGIN,
  'https://app.whatsmedi.example'
);
console.log('wm-runtime-config: 10 assertions passed');

