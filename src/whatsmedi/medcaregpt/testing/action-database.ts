import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { readFile, mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, sep } from 'node:path';

const ident = (s: string) => {
  if (!/^[a-z_][a-z0-9_]*$/.test(s)) throw new Error('Invalid SQL identifier');
  return '"' + s + '"';
};
export async function createActionDatabase() {
  const root = await mkdtemp(join(tmpdir(), 'whatsmedi-gate1-'));
  let pg = new PGlite(join(root, 'database'));
  await pg.exec(`
    create role anon; create role authenticated; create role service_role;
    create schema extensions; create schema auth;
    create function extensions.uuid_generate_v4() returns uuid language sql as 'select gen_random_uuid()';
    create function auth.role() returns text language sql as 'select ''service_role''::text';
    -- Supabase exposes auth.users before application migrations are applied.
    -- Keep the disposable fixture's dependency ordering identical so identity,
    -- authorization and provider-request migrations can create valid FKs.
    create table auth.users(
      id uuid primary key,
      phone text,
      phone_confirmed_at timestamptz
    );
    create table accounts(id uuid primary key);
    create table contacts(id uuid primary key, account_id uuid references accounts(id), phone text, name text, unique(account_id,id));
    create function update_updated_at_column() returns trigger language plpgsql as $$ begin new.updated_at=now(); return new; end $$;
  `);
  for (const migration of [
    '043_whatsmedi_identity.sql',
    '044_whatsmedi_identity_resolution.sql',
    '045_whatsmedi_healthos_core.sql',
    '047_whatsmedi_person_authorization.sql',
    // The action and Gate 5 RPCs resolve through the WhatsMedi-owned mapping
    // boundary. Load it in the same order as the hosted migration chain so
    // disposable runs exercise the real identity contract (not a stub).
    '20261101120000_whatsmedi_owned_identity.sql',
    '20260921170237_whatsmedi_ai_tenant_data.sql',
    '20260924231049_whatsmedi_gate2_transactions.sql',
    '20260926090000_whatsmedi_action_execution.sql',
    '20261103170000_whatsmedi_action_patient_actor.sql',
  ])
    await pg.exec(
      (
        await readFile(
          join(process.cwd(), 'supabase/migrations', migration),
          'utf8'
        )
      ).replace(/^\uFEFF/, '')
    );

  let failFinish = false;
  let loseGate5ProviderResponse = false;
  const transport: typeof fetch = async (input, init) => {
    try {
      const url = new URL(String(input));
      const name = url.pathname.split('/').at(-1)!;
      const body = init?.body ? JSON.parse(String(init.body)) : null;
      if (url.pathname.includes('/rpc/')) {
        if (
          failFinish &&
          (name === 'finish_whatsmedi_action' ||
            name === 'finish_whatsmedi_gate5_action')
        )
          return Response.json(
            { message: 'Injected transport outage' },
            { status: 503 }
          );
        const keys = Object.keys(body);
        const params = keys.map((k) =>
          k === 'p_documents' && Array.isArray(body[k])
            ? body[k]
            : typeof body[k] === 'object' && body[k] !== null
            ? JSON.stringify(body[k])
            : body[k]
        );
        const call =
          ident(name) +
          '(' +
          keys.map((k, i) => ident(k) + ' => $' + (i + 1)).join(',') +
          ')';
        if (name === 'resolve_whatsmedi_identity') {
          const rows = (await pg.query('select * from ' + call, params)).rows;
          return Response.json(
            new Headers(init?.headers).get('Accept')?.includes('object')
              ? rows[0]
              : rows
          );
        }
        const rows = (
          await pg.query<{ value: unknown }>(
            'select ' + call + ' as value',
            params
          )
        ).rows;
        // Simulate an ambiguous network loss only after the RPC transaction
        // has committed. This is intentionally distinct from an injected
        // provider-write failure, which must roll back before any request is
        // durable.
        if (
          loseGate5ProviderResponse &&
          name === 'create_whatsmedi_gate5_appointment'
        )
          return Response.json(
            { message: 'Injected committed provider response loss' },
            { status: 503 }
          );
        return Response.json(rows[0].value);
      }
      if ((init?.method ?? 'GET') === 'POST') {
        if (!['whatsmedi_ai_audit', 'early_access_registrations'].includes(name))
          throw new Error('Unexpected direct insert: ' + name);
        const keys = Object.keys(body);
        await pg.query(
          'insert into ' +
            ident(name) +
            '(' +
            keys.map(ident).join(',') +
            ') values(' +
            keys.map((_, i) => '$' + (i + 1)).join(',') +
            ')',
          keys.map((k) =>
            typeof body[k] === 'object' && body[k] !== null
              ? JSON.stringify(body[k])
              : body[k]
          )
        );
        return new Response(null, { status: 201 });
      }
      const values: string[] = [];
      const conditions: string[] = [];
      let limit: number | undefined;
      for (const [k, v] of url.searchParams) {
        if (k === 'select') continue;
        if (k === 'limit') {
          if (!/^\d+$/.test(v) || Number(v) > 1000)
            throw new Error('Invalid test query limit');
          limit = Number(v);
          continue;
        }
        if (!v.startsWith('eq.')) throw new Error('Unsupported test query');
        values.push(v.slice(3));
        conditions.push(ident(k) + '=$' + values.length);
      }
      const rows = (
        await pg.query(
          'select * from ' +
            ident(name) +
            (conditions.length ? ' where ' + conditions.join(' and ') : '') +
            (limit === undefined ? '' : ' limit ' + limit),
          values
        )
      ).rows;
      return Response.json(
        new Headers(init?.headers).get('Accept')?.includes('object')
          ? (rows[0] ?? null)
          : rows
      );
    } catch (e) {
      return Response.json(
        {
          message: e instanceof Error ? e.message : String(e),
          code: (e as { code?: string }).code ?? 'TEST_DATABASE_ERROR',
        },
        { status: 400 }
      );
    }
  };
  const db = createClient('https://gate1-test.invalid', 'service-test-key', {
    global: { fetch: transport },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return {
    db,
    sql: () => pg,
    setFinishFailure(value: boolean) {
      failFinish = value;
    },
    setGate5ProviderResponseLoss(value: boolean) {
      loseGate5ProviderResponse = value;
    },
    async reopen() {
      await pg.close();
      pg = new PGlite(join(root, 'database'));
      await pg.waitReady;
    },
    /** Independent-process durability probe while this fixture releases its file lock. */
    async withClosedDatabase<T>(
      reader: (directory: string) => Promise<T>
    ): Promise<T> {
      await pg.close();
      try {
        return await reader(join(root, 'database'));
      } finally {
        pg = new PGlite(join(root, 'database'));
        await pg.waitReady;
      }
    },
    async close() {
      await pg.close();
      if (
        !resolve(root).startsWith(resolve(tmpdir()) + sep) ||
        !root.includes('whatsmedi-gate1-')
      )
        throw new Error('Invalid fixture cleanup path');
      await rm(root, { recursive: true, force: true });
    },
  };
}
