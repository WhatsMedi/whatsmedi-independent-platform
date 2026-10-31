import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const sourceRoot = fileURLToPath(new URL('../src/', import.meta.url));
const suspiciousMojibake = /(?:Ã.|Â.|â.|\uFFFD)/u;
const htmlFiles = [];

function collectHtml(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) collectHtml(path);
    else if (entry.name.endsWith('.html')) htmlFiles.push(path);
  }
}

collectHtml(sourceRoot);
assert.ok(htmlFiles.length >= 126, 'the complete public HTML route set must be present');

for (const file of htmlFiles) {
  const html = readFileSync(file, 'utf8');
  assert.doesNotMatch(html, suspiciousMojibake, `${file} contains a visible encoding-corruption marker`);
}

const restoredFaq = readFileSync(join(sourceRoot, 'faq.html'), 'utf8');
assert.match(restoredFaq, /<\/html>/i, 'the restored FAQ must close its html root');
const pharmacyFaq = readFileSync(join(sourceRoot, 'providers/pharmacies.html'), 'utf8');
assert.ok((pharmacyFaq.match(/<details class="faq-item">/g) ?? []).length >= 100, 'the approved pharmacy question set must remain in its provider category');
assert.match(restoredFaq, /Four connected audiences/, 'the shared help centre must use universal positioning');

console.log(`public-text-encoding: ${htmlFiles.length} HTML files passed`);

