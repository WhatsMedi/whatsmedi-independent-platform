import fs from 'node:fs';
import path from 'node:path';

const root = process.cwd();
const scanRoots = ['src/app', 'src/components', 'src/lib', 'src/whatsmedi'];
const forbidden = [
  /https?:\/\/[^\s'"`<>]*wacrm[^\s'"`<>]*/i,
  /(?:^|[/'"`])wacrm(?:[/'"`]|$)/i,
  /localhost:3111/i,
  /wacrm-production/i,
  /WhatsMediHQ\/wacrm/i,
];
const explicitAllow = new Set([
  path.normalize('src/lib/independent-runtime.ts'),
  path.normalize('src/lib/independent-runtime.test.ts'),
]);
const testOrFixture = (file) => /(?:\.test\.|\.spec\.|fixtures?|testing)/i.test(file);
const files = [];
function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else if (/\.(?:ts|tsx|js|jsx|mjs|cjs)$/.test(entry.name)) files.push(full);
  }
}
for (const rootDir of scanRoots) walk(path.join(root, rootDir));
const findings = [];
for (const file of files) {
  const rel = path.normalize(path.relative(root, file));
  if (explicitAllow.has(rel) || testOrFixture(rel)) continue;
  const lines = fs.readFileSync(file, 'utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    const intentionalDestinationGuard = rel === path.normalize('src/whatsmedi/provider-experience/service.ts') && /wacrm\/i\.test\(destination\)/.test(line);
    if (!intentionalDestinationGuard && forbidden.some((rule) => rule.test(line))) findings.push({ file: rel, line: index + 1 });
  });
}
if (findings.length) {
  console.error('Forbidden WACRM runtime references detected:');
  for (const finding of findings) console.error(`${finding.file}:${finding.line}`);
  process.exit(1);
}
console.log(`Zero-WACRM runtime scan passed (${files.length} source files checked; tests/fixtures excluded).`);
