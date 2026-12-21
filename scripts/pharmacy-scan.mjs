// One private batch. Never pass service credentials or document identifiers to the scanner.
import { createClient } from '@supabase/supabase-js';
import { createHash, randomUUID } from 'node:crypto';
import { spawn } from 'node:child_process';
import { isAbsolute } from 'node:path';
const binary = process.env.WHATSMEDI_CLAMSCAN;
async function verdict(buffer) {
  return new Promise((resolve) => {
    const child = spawn(
      binary,
      [
        '--no-summary',
        '--stdout',
        '--alert-encrypted=yes',
        '--alert-exceeds-max=yes',
        '--fail-if-cvd-older-than=2',
        '-',
      ],
      {
        windowsHide: true,
        timeout: 45000,
        killSignal: 'SIGKILL',
        shell: false,
        env: {
          PATH: process.env.PATH,
          TEMP: process.env.TEMP,
          TMP: process.env.TMP,
          SystemRoot: process.env.SystemRoot,
          LANG: 'C',
        },
      }
    );
    let output = '',
      failed = false;
    child.on('error', () => resolve(null));
    child.stdin.on('error', () => {
      failed = true;
    });
    child.stderr.on('data', () => {
      failed = true;
    });
    child.stdout.on('data', (chunk) => {
      if (output.length < 2048) output += chunk;
      else failed = true;
    });
    child.once('close', (code) =>
      resolve(
        failed
          ? null
          : code === 0 && output.trim() === 'stdin: OK'
            ? 'CLEAN'
            : code === 1 && output.trim().endsWith(' FOUND')
              ? 'REJECTED'
              : null
      )
    );
    child.stdin.end(buffer);
  });
}
async function batch() {
  if (!binary || !isAbsolute(binary)) throw Error();
  const db = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY,
    { auth: { persistSession: false, autoRefreshToken: false } }
  );
  const { data, error } = await db
    .from('wm_bridge_documents')
    .select(
      'id,account_id,request_id,grant_id,storage_path,byte_size,sha256,wm_bridge_grants!inner(expires_at)'
    )
    .eq('scan_state', 'QUARANTINED')
    .is('attached_at', null)
    .gt('wm_bridge_grants.expires_at', new Date().toISOString())
    .limit(25);
  if (error || !data) throw Error();
  let applied = 0;
  for (const row of data) {
    if (
      row.storage_path !== [row.account_id, row.request_id, row.id].join('/') ||
      row.byte_size < 1 ||
      row.byte_size > 6291456
    )
      continue;
    const file = await db.storage.from('whatsmedi-bridge-quarantine').download(row.storage_path);
    if (file.error || file.data?.size !== row.byte_size) continue;
    const bytes = Buffer.from(await file.data.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== row.sha256) continue;
    const state = await verdict(bytes);
    if (!state) continue;
    const result = await db
      .from('wm_bridge_documents')
      .update({ scan_state: state, scanner_reference: 'clamav:' + randomUUID() })
      .eq('id', row.id)
      .eq('grant_id', row.grant_id)
      .eq('account_id', row.account_id)
      .eq('sha256', row.sha256)
      .eq('scan_state', 'QUARANTINED')
      .is('attached_at', null)
      .select('id');
    if (!result.error && result.data?.length === 1) applied++;
  }
  console.log('Scan records updated', applied, 'of', data.length);
  if (applied < data.length) process.exitCode = 1;
}
batch().catch(() => {
  console.error('Private scan batch unavailable');
  process.exitCode = 1;
});
