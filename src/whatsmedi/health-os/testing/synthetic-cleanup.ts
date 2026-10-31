/** Maintenance harness only. Never expose this capability through a public RPC/route.
 * Retires access; deliberately retains synthetic facts and their immutable history.
 * No Auth user is created by the proposed hosted harness: use a preapproved test actor.
 */
export interface SyntheticRun {
  runId: string;
  accountId: string;
  personId: string;
  actorId: string;
  apiKeyId: string;
  consentIds: string[];
}
interface SQL {
  query<T>(sql: string, values?: unknown[]): Promise<{ rows: T[] }>;
}
interface TransactionalSQL extends SQL {
  transaction<T>(callback: (tx: SQL) => Promise<T>): Promise<T>;
}
export async function retireSyntheticRun(
  db: TransactionalSQL,
  run: SyntheticRun
) {
  const ids = [
    run.runId,
    run.accountId,
    run.personId,
    run.actorId,
    run.apiKeyId,
    ...run.consentIds,
  ];
  if (
    !run.consentIds.length ||
    new Set(run.consentIds).size !== run.consentIds.length ||
    ids.some(
      (id) =>
        !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          id
        )
    )
  )
    throw new Error('Invalid exact run manifest');
  const marker = `gate3-cert:${run.runId}`;
  return db.transaction(async (tx) => {
    await tx.query('select pg_advisory_xact_lock(hashtextextended($1,0))', [
      marker,
    ]);
    const key = await tx.query<{ id: string }>(
      'select id from api_keys where id=$1 and account_id=$2 and created_by=$3 and name=$4 for update',
      [run.apiKeyId, run.accountId, run.actorId, marker]
    );
    if (key.rows.length !== 1)
      throw new Error('API credential is not owned by this synthetic run');
    for (const id of run.consentIds) {
      const consent = await tx.query<{ id: string }>(
        `select a.id from whatsmedi_person_authorizations a where a.id=$1 and a.account_id=$2 and a.person_id=$3 and a.actor_type='provider' and a.actor_id=$4
        and exists(select 1 from whatsmedi_consent_evidence e where e.authorization_id=a.id and e.account_id=a.account_id and e.captured_by=$4::uuid and e.evidence_reference=$5 and e.channel='synthetic_fixture' and e.operation='grant') for update`,
        [id, run.accountId, run.personId, run.actorId, marker]
      );
      if (consent.rows.length !== 1)
        throw new Error('Consent is not owned by this synthetic run');
    }
    await tx.query(
      'update api_keys set revoked_at=coalesce(revoked_at,now()) where id=$1 and account_id=$2',
      [run.apiKeyId, run.accountId]
    );
    for (const id of run.consentIds)
      await tx.query(
        "update whatsmedi_person_authorizations set status='revoked' where id=$1 and account_id=$2 and person_id=$3",
        [id, run.accountId, run.personId]
      );
    await tx.query(
      `insert into whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
      select $1,$2,'healthos.synthetic.retired',jsonb_build_object('personId',$3::text,'actorId',$4::text,'retainedImmutableHistory',true)
      where not exists(select 1 from whatsmedi_ai_audit where account_id=$1 and correlation_id=$2 and action='healthos.synthetic.retired')`,
      [run.accountId, marker, run.personId, run.actorId]
    );
    return {
      retired: true,
      retained:
        'synthetic facts, identity anchors, ledger, immutable history and audit',
    };
  });
}
