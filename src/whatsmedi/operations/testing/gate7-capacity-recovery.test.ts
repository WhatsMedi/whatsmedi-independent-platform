import { describe, expect, it } from 'vitest';
import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { writeFile } from 'node:fs/promises';
import { PGlite } from '@electric-sql/pglite';
import { createOperationalDatabase } from './database';
import { assertIsolatedTestTarget } from './production-target-guard';
import { authorizeAccountAccess } from '../account-authorization';
import { operate } from '../service';
import { createProviderHandoff, resolveProviderExperience } from '@/whatsmedi/provider-experience/service';

describe('Gate 7 local SQL capacity and snapshot recovery', () => {
  it('measures a bounded B2B burst and restores a consistent synthetic snapshot into a separate database', async () => {
    assertIsolatedTestTarget();
    const fixture = await createOperationalDatabase();
    let restored: PGlite | undefined;
    try {
      const userId = randomUUID(), accountId = randomUUID(), provisionKey = randomUUID();
      await fixture.sql().query("insert into auth.users values($1,'910000000999',now())", [userId]);
      await fixture.sql().query('insert into accounts(id,owner_user_id) values($1,$2)', [accountId, userId]);
      await fixture.sql().query("insert into profiles values($1,$2,'owner')", [userId, accountId]);
      const actor = await authorizeAccountAccess(fixture.db, { userId, requestedAccountId: accountId });
      const payload = { displayName: 'SYNTHETIC capacity provider', organisationName: 'SYNTHETIC capacity organisation', clinicName: 'SYNTHETIC capacity clinic', providerType: 'DOCTOR' };
      const initial = await operate(fixture.db, actor, provisionKey, 'provision', payload);
      const workload = async (count: number, task: () => Promise<unknown>) => {
        let next = 0, succeeded = 0, failed = 0;
        const latencies: number[] = [];
        const started = performance.now();
        await Promise.all(Array.from({ length: 8 }, async () => {
          while (next++ < count) {
            const begin = performance.now();
            try { await task(); succeeded++; } catch { failed++; }
            latencies.push(performance.now() - begin);
          }
        }));
        const elapsedMs = performance.now() - started;
        latencies.sort((a, b) => a - b);
        return { count, concurrency: 8, succeeded, failed, elapsedMs, requestsPerSecond: count * 1000 / elapsedMs,
          p50Ms: latencies[Math.ceil(count * 0.5) - 1], p95Ms: latencies[Math.ceil(count * 0.95) - 1], maxMs: latencies.at(-1) };
      };
      const memoryBefore = process.memoryUsage().rss;
      const reads = await workload(128, async () => {
        expect((await resolveProviderExperience(fixture.db, actor)).accountId).toBe(accountId);
      });
      const duplicateWrites = await workload(64, async () => {
        expect(await operate(fixture.db, actor, provisionKey, 'provision', payload)).toEqual(initial);
      });
      expect(reads.failed + duplicateWrites.failed).toBe(0);
      const commands = await fixture.sql().query<{ n: number }>('select count(*)::int n from whatsmedi_operational_commands where command_key=$1', [provisionKey]);
      expect(commands.rows[0].n).toBe(1);
      expect((await fixture.sql().query<{ n: number }>('select count(*)::int n from whatsmedi_providers')).rows[0].n).toBe(1);
      await createProviderHandoff(fixture.db, actor, '/provider');
      const countsSql = `select
        (select count(*)::int from accounts) accounts,
        (select count(*)::int from profiles) profiles,
        (select count(*)::int from whatsmedi_providers) providers,
        (select count(*)::int from whatsmedi_operational_commands) commands,
        (select count(*)::int from whatsmedi_ai_audit) audit,
        (select count(*)::int from whatsmedi_health_events) events,
        (select count(*)::int from whatsmedi_provider_handoffs) handoffs`;
      const sourceCounts = (await fixture.sql().query(countsSql)).rows[0];
      const snapshot = await fixture.sql().dumpDataDir();
      await fixture.sql().query('insert into accounts(id) values($1)', [randomUUID()]);
      const restoreStarted = performance.now();
      restored = new PGlite({ loadDataDir: snapshot });
      await restored.waitReady;
      expect((await restored.query(countsSql)).rows[0]).toEqual(sourceCounts);
      const identity = (await restored.query<{ account_id: string; user_id: string }>('select account_id,user_id from profiles')).rows[0];
      expect(identity).toEqual({ account_id: accountId, user_id: userId });
      const audit = await restored.query<{ n: number }>("select count(*)::int n from whatsmedi_ai_audit where account_id=$1 and metadata->>'actorId'=$2", [accountId, userId]);
      expect(audit.rows[0].n).toBeGreaterThan(0);
      const evidence = {
        scope: 'LOCAL_PGLITE_SQL_ONLY; not HTTP/Auth/PostgREST/Redis/hosted capacity or DR',
        workload: '128 provider-context reads then 64 duplicate provision commands; 8 concurrent callers',
        reads, duplicateWrites, rssBeforeBytes: memoryBefore, rssAfterBytes: process.memoryUsage().rss,
        duplicateCommandsPersisted: commands.rows[0].n,
        backup: { mechanism: 'PGlite dumpDataDir snapshot', restoreTarget: 'separate disposable in-memory PGlite',
          restoredCounts: sourceCounts, restoreMs: performance.now() - restoreStarted,
          snapshotBytes: snapshot.size, rpoAssumption: 'snapshot cutoff only; one post-snapshot account intentionally excluded',
          hostedBackupConfigured: 'UNPROVEN', hostedRestoreProven: false },
        productionWrites: 0,
      };
      await writeFile('docs/execution/current-local-capacity-recovery.json', JSON.stringify(evidence, null, 2) + '\n');
    } finally { await restored?.close(); await fixture.close(); }
  }, 60000);
});
