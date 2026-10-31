import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const order = readFileSync(new URL('src/pharmacy/order/index.html', root), 'utf8');
const runtime = readFileSync(new URL('src/order-live.js', root), 'utf8');

assert.match(order, /<script src="\/wm-deployment-config\.js"/);
assert.match(order, /<script src="\/wm-runtime-config\.js"/);
assert.match(runtime, /function secureRequestHandoff\(\)/);
assert.match(runtime, /url\.searchParams\.set\('next','\/pharmacy\/request'\)/);
assert.match(runtime, /url\.searchParams\.set\('source','public'\)/);
assert.match(runtime, /event\.stopImmediatePropagation\(\)/);
assert.match(runtime, /form\.noValidate\s*=\s*true/);
assert.match(runtime, /Opening secure sign-in\. Your request details and files have not been sent/);
assert.doesNotMatch(runtime, /Creating request|uploadPrescriptions|medicineList|prescriptionDocumentIds|uploadToken/);

console.log('public-seeker-handoff: 9 assertions passed');
