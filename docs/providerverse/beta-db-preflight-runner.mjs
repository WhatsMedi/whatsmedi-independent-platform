/** Strict reader for psql -XqAt stdout. No network or database writes. */
import { readFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { evaluatePreflight, requirements } from './beta-db-preflight.mjs';
export function evaluateOutput(text) {
  if (typeof text !== 'string' || text.length > 100_000) return {ready:false,reason:'invalid_output'};
  try { return evaluatePreflight(JSON.parse(text)); }
  catch { return {ready:false,reason:'invalid_output'}; }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const output = evaluateOutput(readFileSync(0,'utf8'));
  console.log(JSON.stringify({gate:'canonical_reception_acl',expectedChecks:requirements.length,...output},null,2));
  if (!output.ready) process.exitCode=1;
}
