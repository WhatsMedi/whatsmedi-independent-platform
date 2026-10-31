import { it, expect } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { createClient } from '@supabase/supabase-js';
import { writeFile } from 'node:fs/promises';
import { join, resolve, sep } from 'node:path';
import { tmpdir } from 'node:os';
import { authorizeAccountAccess } from '../../operations/account-authorization';
import { patient360WithHealthOS } from '../patient360';

it('reads committed state in an independent process without parent application memory', async () => {
  const dir = resolve(process.env.HEALTH_OS_LOCAL_DATA!);
  if (
    !dir.startsWith(resolve(tmpdir()) + sep) ||
    !dir.includes('whatsmedi-gate1-')
  )
    throw new Error('Local fixture required');
  expect(process.pid).not.toBe(Number(process.env.HEALTH_OS_PARENT_PID));
  const pg = new PGlite(dir);
  const ident = (v: string) => {
    if (!/^[a-z_][a-z0-9_]*$/.test(v)) throw new Error('Invalid identifier');
    return `"${v}"`;
  };
  const db = createClient(
    'https://local-fixture.invalid',
    'synthetic-no-network',
    {
      auth: { persistSession: false, autoRefreshToken: false },
      global: {
        fetch: async (input, init) => {
          const url = new URL(String(input)),
            name = url.pathname.split('/').at(-1)!;
          if (url.pathname.includes('/rpc/')) {
            const body = JSON.parse(String(init?.body)),
              keys = Object.keys(body);
            const rows = await pg.query<{ value: unknown }>(
              `select ${ident(name)}(${keys.map((key, i) => `${ident(key)} => $${i + 1}`).join(',')}) as value`,
              keys.map((key) => body[key])
            );
            return Response.json(rows.rows[0].value);
          }
          if (name !== 'profiles') throw new Error('Unexpected read');
          const result = await pg.query(
            'select * from profiles where user_id=$1',
            [url.searchParams.get('user_id')!.slice(3)]
          );
          return Response.json(result.rows[0] ?? null);
        },
      },
    }
  );
  try {
    const actor = await authorizeAccountAccess(db, {
      userId: process.env.HEALTH_OS_LOCAL_USER!,
    });
    const state = await patient360WithHealthOS(
      db,
      actor,
      process.env.HEALTH_OS_LOCAL_PERSON!
    );
    const event = state.healthOS.timeline.find(
      (e) => e.eventId === process.env.HEALTH_OS_LOCAL_EVENT
    )!;
    const fact = state.healthOS.observations.find(
      (f) => f.id === event.relatedEntity!.id
    )!;
    expect(fact.valueNumeric).toBe(0);
    expect(fact.unit).toBe('mg');
    expect(event.metadata.valueNumeric).toBe(0);
    await writeFile(
      join(dir, '..', 'runtime-proof.json'),
      JSON.stringify({
        pid: process.pid,
        eventId: event.eventId,
        valueNumeric: fact.valueNumeric,
        unit: fact.unit,
      })
    );
  } finally {
    await pg.close();
  }
}, 30000);
