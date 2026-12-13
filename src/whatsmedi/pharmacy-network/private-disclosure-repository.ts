import { createHash } from 'node:crypto';
import { isAccountAuthorization, type AccountAuthorization } from '../operations/account-authorization';
import type { SqlExecutor } from '../health-os/canonical-hyperlocal-repository';
import { parsePharmacyDraft } from './registry-draft';
import { prepareStockSnapshot } from './stock-disclosure-draft';

/** Isolated transaction adapter for the reviewed schema candidate. Not a hosted
 * migration or HTTP endpoint. Only a trusted server can supply actor and SQL
 * executor. No credential documents, publication or commerce are enabled. */
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export type DisclosureCommand = { profile: unknown; csv: string; observedAt: string; commandKey: string; expectedVersion: number };
type Saved = { id: string; version: number; payload_digest: string; disclosure: unknown; stock_rows: unknown; stock_observed_at: string };
const deny = (code: string): never => { throw new Error(code); };

async function ownedProvider(tx: SqlExecutor, actor: AccountAuthorization) {
  if (!isAccountAuthorization(actor) || !['owner','admin'].includes(actor.role)) deny('OWNER_AUTHORIZATION_REQUIRED');
  const r = await tx.query<{ id: string }>(`select p.id from public.whatsmedi_providers p
    join public.whatsmedi_provider_activation_profiles a on a.account_id=p.account_id and a.provider_id=p.id
    join public.profiles m on m.account_id=p.account_id and m.user_id=p.user_id
    where p.account_id=$1 and p.user_id=$2 and m.account_role in ('owner','admin')
      and a.provider_type='PHARMACY' and a.lifecycle_state in ('pending_credentials','pending_review','active')
      and a.public_listing_enabled=false and a.regulated_services_enabled=false
    for update of p,a,m`, [actor.accountId, actor.userId]);
  if (r.rows.length !== 1) deny('OWNED_PHARMACY_REQUIRED');
  return r.rows[0].id;
}
const project = (row: Saved) => ({
  id:row.id, version:row.version, disclosure:row.disclosure, stock:row.stock_rows,
  observedAt:row.stock_observed_at, publicationAuthorized:false as const,
});
const fields = "id,version,payload_digest,disclosure,stock_rows,to_char(stock_observed_at at time zone 'UTC','YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"') as stock_observed_at";

export function prepareDisclosureCommand(input: DisclosureCommand, now: Date) {
  if (!input || Object.keys(input).some(k=>!['profile','csv','observedAt','commandKey','expectedVersion'].includes(k))) deny('INVALID_COMMAND');
  if (typeof input.commandKey !== 'string' || !uuid.test(input.commandKey) || !Number.isSafeInteger(input.expectedVersion) || input.expectedVersion<0 || input.expectedVersion>=2147483647) deny('INVALID_COMMAND');
  if (typeof input.csv!=='string' || Buffer.byteLength(input.csv,'utf8')>10000000) deny('INVALID_STOCK_FILE');
  const profile = parsePharmacyDraft(input.profile);
  const snapshot = prepareStockSnapshot({csv:input.csv,category:profile.category,observedAt:input.observedAt},now);
  const payload = {profile,stock:snapshot.rows,observedAt:snapshot.observedAt,expectedVersion:input.expectedVersion};
  const digest = createHash('sha256').update(JSON.stringify(payload)).digest('hex');
  return { profile, snapshot, digest };
}

export class PrivateDisclosureRepository {
  constructor(private readonly db: SqlExecutor) {}
  async save(actor: AccountAuthorization, input: DisclosureCommand, now = new Date()) {
    if (!isAccountAuthorization(actor)) deny('OWNER_AUTHORIZATION_REQUIRED');
    const { profile, snapshot, digest } = prepareDisclosureCommand(input, now);
    if (!this.db.transaction) throw new Error('TRANSACTION_REQUIRED');
    return this.db.transaction(async tx => {
      const provider = await ownedProvider(tx,actor);
      const prior = await tx.query<Saved>(`select ${fields} from public.wpn_disclosure_draft_versions where account_id=$1 and provider_id=$2 and command_key=$3`,[actor.accountId,provider,input.commandKey]);
      if (prior.rows[0]) {
        if (prior.rows[0].payload_digest!==digest) deny('COMMAND_CONFLICT');
        return {...project(prior.rows[0]),replayed:true};
      }
      const latest = await tx.query<{version:number}>(`select version from public.wpn_disclosure_draft_versions where account_id=$1 and provider_id=$2 order by version desc limit 1`,[actor.accountId,provider]);
      if ((latest.rows[0]?.version??0)!==input.expectedVersion) deny('STALE_VERSION');
      const result = await tx.query<Saved>(`insert into public.wpn_disclosure_draft_versions(account_id,provider_id,version,command_key,payload_digest,jurisdiction,category,disclosure,stock_rows,stock_observed_at)
        values($1,$2,$3,$4,$5,'IN-UP',$6,$7::jsonb,$8::jsonb,$9) returning ${fields}`,
      [actor.accountId,provider,input.expectedVersion+1,input.commandKey,digest,profile.category,JSON.stringify(profile),JSON.stringify(snapshot.rows),snapshot.observedAt]);
      if (result.rows.length!==1) deny('PERSISTENCE_FAILED');
      return {...project(result.rows[0]),replayed:false};
    });
  }
  async latest(actor: AccountAuthorization) {
    if (!isAccountAuthorization(actor)) deny('OWNER_AUTHORIZATION_REQUIRED');
    if (!this.db.transaction) throw new Error('TRANSACTION_REQUIRED');
    return this.db.transaction(async tx => {
      const provider=await ownedProvider(tx,actor);
      const result=await tx.query<Saved>(`select ${fields} from public.wpn_disclosure_draft_versions where account_id=$1 and provider_id=$2 order by version desc limit 1`,[actor.accountId,provider]);
      return result.rows[0]?project(result.rows[0]):null;
    });
  }
}
