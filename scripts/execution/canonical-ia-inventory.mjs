import { readdir, readFile, writeFile, mkdir } from 'node:fs/promises';
import { resolve, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '../..');
const routes = [];
async function walk(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = resolve(directory, entry.name);
    if (entry.isDirectory()) await walk(path);
    else if (/^(page|route)\.(tsx?|jsx?)$/.test(entry.name)) {
      const source = relative(root, path).replaceAll('\\', '/');
      const segments = relative(resolve(root, 'src/app'), dirname(path)).replaceAll('\\', '/').split('/').filter(x => x && !/^\(.*\)$/.test(x));
      const route = '/' + segments.join('/');
      routes.push({ route, source, kind: entry.name.startsWith('page.') ? 'page' : 'handler', dynamic: route.includes('[') });
    }
  }
}
await walk(resolve(root, 'src/app'));
routes.sort((a,b) => a.route.localeCompare(b.route) || a.source.localeCompare(b.source));
const result = { schemaVersion: 1, scope: 'Source inventory only; route existence is not proof of availability, authorisation or indexability.', routes };
const output = resolve(root, 'src/whatsmedi/website/route-inventory.json');
const bytes = JSON.stringify(result, null, 2) + '\n';
if (process.argv.includes('--check')) {
  if (await readFile(output, 'utf8') !== bytes) throw new Error('IA inventory is stale. Run node scripts/execution/canonical-ia-inventory.mjs');
} else { await mkdir(dirname(output), { recursive: true }); await writeFile(output, bytes); }
console.log(`IA inventory: ${routes.filter(r => r.kind === 'page').length} page templates, ${routes.filter(r => r.kind === 'handler').length} handler templates.`);
