import { describe, expect, it } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { pgliteSqlExecutor } from './pglite-sql-executor'

describe('PGlite SqlExecutor transactions', () => {
  it('commits transaction-scoped writes and rolls back on failure', async () => {
    const pg = new PGlite()
    await pg.exec('create table tx_probe(id integer primary key, value text)')
    const db = pgliteSqlExecutor(pg)
    await db.transaction!(async (tx) => {
      await tx.query('insert into tx_probe values ($1,$2)', [1, 'committed'])
    })
    await expect(db.transaction!(async (tx) => {
      await tx.query('insert into tx_probe values ($1,$2)', [2, 'rolled-back'])
      throw new Error('injected outbox failure')
    })).rejects.toThrow('injected outbox failure')
    const rows = await db.query<{ id: number; value: string }>('select * from tx_probe order by id')
    expect(rows.rows).toEqual([{ id: 1, value: 'committed' }])
    await pg.close()
  }, 20000)
})
