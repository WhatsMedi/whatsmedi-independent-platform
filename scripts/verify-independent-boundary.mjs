import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'

const root = process.cwd()
const excluded = new Set(['node_modules', '.git', '.next', '.testing-evidence', 'apps', 'mcp-server', 'docs'])
const forbidden = [/https?:\/\/[^\s"'`)]*wacrm/i, /WACRM_BASE_URL|WACRM_API_KEY|WHATSMEDI_WACRM_ORIGIN/]
const allowedBoundaryFile = path.join('src', 'lib', 'independent-runtime.ts')
const hits = []

async function walk(dir) {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    if (entry.isDirectory() && excluded.has(entry.name)) continue
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) await walk(full)
    else if (/\.(?:ts|tsx|js|mjs|json)$/.test(entry.name)) {
      const rel = path.relative(root, full)
      if (rel === allowedBoundaryFile || rel.endsWith('verify-independent-boundary.mjs') || rel.endsWith('.test.ts') || rel.endsWith('.test.tsx')) continue
      const source = await readFile(full, 'utf8')
      if (forbidden.some((pattern) => pattern.test(source))) hits.push(rel)
    }
  }
}

await walk(root)
if (hits.length) {
  console.error('Independent boundary violation:', hits.join(', '))
  process.exit(1)
}
console.log('Independent boundary verified: no WACRM runtime URL or connection setting found.')
