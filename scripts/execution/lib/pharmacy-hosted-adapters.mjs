const json = async (response) => {
  const contentType = response.headers.get('content-type') ?? '';
  const raw = await response.text();
  if (contentType.includes('text/html') || /Protected by Vercel Authentication|vercel-auth/i.test(raw)) throw new Error('VERCEL_DEPLOYMENT_PROTECTION_FAILED');
  let body = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = { error: 'invalid_json_response' }; }
  if (!response.ok) throw new Error(`HOSTED_HTTP_${response.status}:${JSON.stringify(body)}`);
  return body;
};

import { spawn } from 'node:child_process';
import path from 'node:path';

const runVercelCurl = (url, init) => new Promise((resolve, reject) => {
  const entry = process.env.VERCEL_CLI_ENTRYPOINT ?? path.join(process.env.APPDATA ?? '', 'npm', 'node_modules', 'vercel', 'dist', 'vc.js');
  const lines = ['silent', 'show-error', `request = "${init.method ?? 'GET'}"`, 'write-out = "\\n__WHATSMEDI_STATUS__:%{http_code}"'];
  for (const [key, value] of Object.entries(init.headers ?? {})) lines.push(`header = "${key}: ${String(value).replaceAll('"', '\\"')}"`);
  if (init.body) lines.push(`data-raw = "${String(init.body).replaceAll('\\', '\\\\').replaceAll('"', '\\"').replaceAll('\n', '\\n')}"`);
  const safeUrl = new URL(url);
  safeUrl.searchParams.delete('_vercel_share');
  const childEnv = { ...process.env, HTTP_PROXY: '', HTTPS_PROXY: '', ALL_PROXY: '' };
  const child = spawn(process.execPath, [entry, 'curl', safeUrl.toString(), '--', '--config', '-'], { shell: false, windowsHide: true, env: childEnv, stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = ''; let stderr = ''; child.stdout.on('data', (chunk) => { stdout += chunk; }); child.stderr.on('data', (chunk) => { stderr += chunk; });
  child.on('error', () => reject(new Error('VERCEL_CLI_TRANSPORT_FAILED')));
  child.on('close', (code) => { if (code !== 0) return reject(new Error('VERCEL_CLI_TRANSPORT_FAILED')); const combined = `${stdout}\n${stderr}`; const match = combined.match(/__WHATSMEDI_STATUS__:(\d{3})/); const status = match ? Number(match[1]) : 200; let body = (match ? combined.slice(0, match.index) : combined).replace(/^Vercel CLI[^\r\n]*\r?\n/, '').trim(); const first = body.indexOf('{'); const last = body.lastIndexOf('}'); if (first >= 0 && last >= first) body = body.slice(first, last + 1); resolve({ status, headers: new Headers({ 'content-type': 'application/json' }), text: async () => body, ok: status >= 200 && status < 300 }); });
  child.stdin.end(lines.join('\n'));
});

const call = async (baseUrl, session, path, init = {}) => {
  // Deployment protection and application authentication are separate layers.
  // The share credential is process-local and is never logged or persisted.
  const url = new URL(path, baseUrl);
  const share = process.env.WHATSMEDI_E2E_VERCEL_SHARE;
  if (share) url.searchParams.set('_vercel_share', share);
  const request = {
    ...init,
    headers: {
      authorization: `Bearer ${session.access_token}`,
      'content-type': 'application/json',
      ...(process.env.WHATSMEDI_E2E_VERCEL_BYPASS
        ? { 'x-vercel-protection-bypass': process.env.WHATSMEDI_E2E_VERCEL_BYPASS }
        : {}),
      ...(init.headers ?? {}),
    },
  };
  const response = process.env.WHATSMEDI_E2E_TRANSPORT === 'vercel-cli' ? await runVercelCurl(url.toString(), request) : await fetch(url, request);
  return json(response);
};

export async function readOwnedOrders(baseUrl, session) {
  const result = await call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/orders');
  const orders = Array.isArray(result.orders) ? result.orders : [];
  return orders;
}

export async function createRepeatRequest(baseUrl, session, input) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/requests', {
    method: 'POST',
    headers: { 'idempotency-key': input.idempotencyKey },
    body: JSON.stringify(input),
  });
}

export async function readRequest(baseUrl, session, requestId) {
  return call(baseUrl, session, `/api/v1/whatsmedi/pharmacy/requests/${requestId}`);
}

export async function providerInbox(baseUrl, session) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/provider-actions');
}

export async function recordProviderReview(baseUrl, session, requestId) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/review-approvals', { method: 'POST', body: JSON.stringify({ requestId }) });
}

export async function createProviderQuote(baseUrl, session, input) {
  return call(baseUrl, session, '/api/v1/whatsmedi/pharmacy/provider-actions', {
    method: 'POST',
    headers: { 'idempotency-key': input.idempotencyKey },
    body: JSON.stringify({ action: 'quote', ...input }),
  });
}
