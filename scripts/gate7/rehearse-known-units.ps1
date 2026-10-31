$ErrorActionPreference='Stop'
$ProgressPreference='SilentlyContinue'
& node --input-type=module -e "import {assertIsolatedTestTarget} from './src/whatsmedi/operations/testing/production-target-guard.ts'; assertIsolatedTestTarget({NEXT_PUBLIC_SUPABASE_URL:'http://127.0.0.1:54321',DATABASE_URL:'postgresql://127.0.0.1:54322/postgres'});"
if($LASTEXITCODE -ne 0){throw 'Production-target guard rejected rehearsal'}
$versions=@('20260926123000','20260926140000','20261006120000')
$units=@()
foreach($version in $versions){
 $file=@(Get-ChildItem supabase/migrations -Filter "$version*.sql")
 if($file.Count -ne 1){throw 'Known reconciliation unit not unique'}
 $body=(Get-Content -LiteralPath $file[0].FullName -Raw).Trim()
 $body=$body -replace '(?im)^begin;\s*','' -replace '(?im)^commit;\s*',''
 $units+=$body
}
$old=Get-Content supabase/migrations/20260926121000_whatsmedi_one_value_foundation.sql -Raw
$start=$old.IndexOf('create function public.whatsmedi_operate(')
$end=$old.IndexOf('end $$;',$start)
if($start -lt 0 -or $end -lt 0){throw 'Documented pre-correction wrapper unavailable'}
$oldWrapper=$old.Substring($start,$end+$('end $$;'.Length)-$start).Replace('create function public.whatsmedi_operate(','create or replace function public.whatsmedi_operate(')
$sql=@'
begin;
set local client_min_messages='warning';
set local lock_timeout='5s';
set local statement_timeout='30s';
create temporary table gate7_before_rls as
 select n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity
 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind in ('r','p');
drop function public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text);
drop trigger whatsmedi_journeys_attribution on public.whatsmedi_journeys;
drop trigger whatsmedi_journey_steps_shape on public.whatsmedi_journey_steps;
drop function public.whatsmedi_journey_attribution();
drop function public.whatsmedi_journey_step_shape();
drop index public.whatsmedi_journey_steps_sequence;
alter table public.whatsmedi_journey_steps drop column assigned_user_id,drop column sequence,drop column status,drop column step_type;
alter table public.whatsmedi_journeys drop column created_by;
'@
$sql+="`n$oldWrapper`n"+($units -join "`n")
$sql+=@'

do $$
declare denied boolean; begin
 if to_regprocedure('public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text)') is null then raise exception 'Missing signed claim'; end if;
 if (select count(*) from information_schema.columns where table_schema='public' and ((table_name='whatsmedi_journeys' and column_name='created_by') or (table_name='whatsmedi_journey_steps' and column_name in ('assigned_user_id','sequence','status','step_type'))))<>5 then raise exception 'Missing journey columns'; end if;
 if (select count(*) from pg_constraint where conname in ('whatsmedi_journeys_created_by_fkey','whatsmedi_journey_steps_assigned_user_id_fkey'))<>2 then raise exception 'Missing journey constraints'; end if;
 if to_regprocedure('public.whatsmedi_journey_attribution()') is null or to_regprocedure('public.whatsmedi_journey_step_shape()') is null then raise exception 'Missing trigger functions'; end if;
 if (select count(*) from pg_trigger where tgname in ('whatsmedi_journeys_attribution','whatsmedi_journey_steps_shape') and not tgisinternal)<>2 then raise exception 'Missing journey triggers'; end if;
 if to_regclass('public.whatsmedi_journey_steps_sequence') is null then raise exception 'Missing journey index'; end if;
 if not exists(select 1 from pg_proc where oid='public.whatsmedi_operate(uuid,uuid,text,text,jsonb)'::regprocedure and position('Service resource unavailable' in prosrc)>0) then raise exception 'Missing service guard'; end if;
 if exists(select 1 from gate7_before_rls b join pg_namespace n on n.nspname=b.nspname join pg_class c on c.relnamespace=n.oid and c.relname=b.relname where c.relrowsecurity<>b.relrowsecurity or c.relforcerowsecurity<>b.relforcerowsecurity) then raise exception 'RLS changed'; end if;
 if has_function_privilege('authenticated','public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text)','EXECUTE') or has_function_privilege('anon','public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text)','EXECUTE') then raise exception 'Signed claim privilege exposed'; end if;
 perform set_config('request.jwt.claim.role','authenticated',true);
 denied:=false;
 begin perform public.whatsmedi_claim_provider_inbound(null,null,null,null,null,null,null); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Signed claim failed open'; end if;
 denied:=false;
 begin perform public.whatsmedi_operate(null,null,'gate7-rehearsal','service','{}'::jsonb); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Operation failed open'; end if;
end $$;
select 'RECONCILIATION_THREE_UNITS=PASS; DDL_OBJECTS=14; RLS_UNCHANGED=YES; AUTH_FAIL_CLOSED=YES';
rollback;
'@
$raw=$sql | docker exec -i supabase_db_wacrm psql -X -qAt -v ON_ERROR_STOP=1 -U supabase_admin -d postgres 2>$null
if($LASTEXITCODE -ne 0){throw 'Known-unit local rehearsal failed; no expansion permitted'}
if(-not ($raw -match 'RECONCILIATION_THREE_UNITS=PASS')){throw 'Rehearsal pass evidence absent'}
@{units=$versions;status='PASS';ddlObjects=14;rlsUnchanged=$true;authorizationFailClosed=$true;mechanism='Known-unit changes and assertions inside one local transaction; rollback preserves existing local schema/data';productionWrites=0}|ConvertTo-Json -Depth 4|Set-Content docs/gates/gate-7/candidate-reconciliation-20261006.json -Encoding UTF8
$raw
