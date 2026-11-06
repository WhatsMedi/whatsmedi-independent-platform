import type { PGlite } from '@electric-sql/pglite'
import type { SqlExecutor } from '../../health-os/canonical-hyperlocal-repository'

type QueryResult = { rows: Record<string, unknown>[] }

/** Adapts PGlite's real BEGIN/COMMIT/ROLLBACK transaction API to canonical repositories. */
export function pgliteSqlExecutor(pg: PGlite): SqlExecutor {
  return {
    query: async <T = Record<string, unknown>>(sql: string, params?: readonly unknown[]) => (await pg.query<T>(sql, params as unknown[])) as QueryResult as { rows: T[] },
    transaction: async <T>(fn: (tx: SqlExecutor) => Promise<T>) => pg.transaction(async (tx) => fn({
      query: async <R = Record<string, unknown>>(sql: string, params?: readonly unknown[]) => (await tx.query<R>(sql, params as unknown[])) as QueryResult as { rows: R[] },
    })),
  }
}
