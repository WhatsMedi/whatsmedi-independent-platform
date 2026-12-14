import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

// Execute the review-only SQL against a disposable synthetic fixture.
// This is not a hosted-schema or full migration-chain acceptance test.
const doc = readFileSync(resolve(process.cwd(), 'docs/wpn/registry-schema-review.md'), 'utf8');
const candidate = doc.match(/```sql\r?\n([\s\S]*?)```/)?.[1];
if (!candidate) throw new Error('Registry schema candidate missing');
const accountA = '10000000-0000-4000-8000-000000000001';
const accountB = '10000000-0000-4000-8000-000000000002';
const providerA = '20000000-0000-4000-8000-000000000001';
const providerB = '20000000-0000-4000-8000-000000000002';
let db: PGlite;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(`
    create role anon; create role authenticated; create role service_role;
    create table public.whatsmedi_providers (
      account_id uuid not null, id uuid not null, primary key(account_id,id)
    );
    insert into public.whatsmedi_providers values
      ('${accountA}', '${providerA}'), ('${accountB}', '${providerB}');
  `);
  await db.exec(candidate);
});
afterEach(async () => { if (db) await db.close(); });
const insert = (account: string, provider: string, pin = '201301', jurisdiction = 'IN-UP') =>
  db.query(
    'insert into public.wpn_pharmacy_drafts (account_id,provider_id,legal_name,category,premises_address,district,pin_code,jurisdiction) values ($1,$2,$3,$4,$5,$6,$7,$8) returning draft_id,public_slug',
    [account,provider,'Fictional pharmacy','retail','Synthetic address','Gautam Buddha Nagar',pin,jurisdiction]
  );
describe('WPN review-only schema / isolated PGlite fixture', () => {
  it('creates a private record and deterministic opaque slug', async () => {
    const row = (await insert(accountA, providerA)).rows[0] as { draft_id: string; public_slug: string };
    expect(row.public_slug).toBe('ph-' + row.draft_id.replace(/-/g, ''));
  });
  it('rejects a cross-account provider pair', async () => {
    await expect(insert(accountA, providerB)).rejects.toMatchObject({ code: '23503' });
  });
  it('rejects duplicate provider drafts under the provisional cardinality', async () => {
    await insert(accountA, providerA);
    await expect(insert(accountA, providerA)).rejects.toMatchObject({ code: '23505' });
  });
  it('rejects invalid PIN or jurisdiction', async () => {
    await expect(insert(accountA, providerA, '000000')).rejects.toMatchObject({ code: '23514' });
    await expect(insert(accountA, providerA, '201301', 'IN-DL')).rejects.toMatchObject({ code: '23514' });
  });
  it('requires enabled and forced RLS with no direct API role grants', async () => {
    const flags = (await db.query("select relrowsecurity,relforcerowsecurity from pg_class where oid='public.wpn_pharmacy_drafts'::regclass")).rows[0];
    expect(flags).toEqual({ relrowsecurity: true, relforcerowsecurity: true });
    for (const role of ['anon','authenticated','service_role']) {
      for (const privilege of ['SELECT','INSERT','UPDATE','DELETE']) {
        const result = await db.query('select has_table_privilege($1,$2,$3) as allowed',[role,'public.wpn_pharmacy_drafts',privilege]);
        expect(result.rows[0]).toEqual({ allowed: false });
      }
    }
  });
});
