-- REVIEW ONLY: disposable canonical database, after queue-safety-candidate.sql.
-- Synthetic accepted request seed, not an appointment-booking certification.
-- No ACL, trigger, policy or constraint bypass. Entire transaction rolls back.
begin;
set local statement_timeout='30s';
set local lock_timeout='5s';
do $fixture$
declare
 u uuid:=gen_random_uuid(); v uuid:=gen_random_uuid(); a uuid; b uuid;
 pp uuid:=gen_random_uuid(); sp uuid:=gen_random_uuid(); p uuid:=gen_random_uuid();
 org uuid:=gen_random_uuid(); c uuid:=gen_random_uuid(); svc uuid:=gen_random_uuid();
 sl uuid:=gen_random_uuid(); o uuid:=gen_random_uuid(); m uuid:=gen_random_uuid();
 r uuid:=gen_random_uuid(); ap uuid:=gen_random_uuid(); ct uuid:=gen_random_uuid();
begin
 insert into auth.users(id,email,phone,phone_confirmed_at,raw_user_meta_data)
 values(u,'opd-owner-'||u||'@example.invalid','+12025550191',now(),'{"full_name":"Synthetic owner"}'),
       (v,'opd-seeker-'||v||'@example.invalid','+12025550192',now(),'{"full_name":"Synthetic seeker"}');
 select account_id into strict a from public.profiles where user_id=u and account_role::text='owner';
 select account_id into strict b from public.profiles where user_id=v and account_role::text='owner';
 if a=b then raise exception 'Independent tenant fixture required'; end if;
 insert into public.whatsmedi_persons(id,display_name) values(pp,'Synthetic provider'),(sp,'Synthetic seeker');
 insert into public.whatsmedi_person_accounts(account_id,person_id) values(a,pp),(b,sp);
 insert into public.whatsmedi_providers(id,account_id,person_id,user_id,verified_phone,mobile_verified_at,professional_verification,active)
 values(p,a,pp,u,'+12025550191',now(),'not_verified',true);
 insert into public.whatsmedi_organisations(id,account_id,name) values(org,a,'Synthetic OPD organisation');
 insert into public.whatsmedi_clinics(id,account_id,organisation_id,name) values(c,a,org,'Synthetic OPD clinic');
 insert into public.whatsmedi_provider_clinics(account_id,provider_id,clinic_id,role) values(a,p,c,'owner');
 insert into public.whatsmedi_services(id,account_id,provider_id,clinic_id,name,active,capability_code,delivery_mode,location_code,duration_minutes)
 values(svc,a,p,c,'Synthetic consultation',true,'consultation','clinic','CI-ONLY',15);
 insert into public.whatsmedi_provider_service_profiles(service_id,account_id,provider_id,offering_kind,workflow_kind,transaction_mode,queue_enabled,reception_enabled,active)
 values(svc,a,p,'SERVICE','APPOINTMENT','BOOKING',true,false,true);
 insert into public.whatsmedi_supply_slots(id,account_id,service_id,starts_at,ends_at,timezone,capacity,created_by)
 values(sl,a,svc,now(),now()+interval '15 minutes','Asia/Kolkata',1,u);
 insert into public.whatsmedi_marketplace_offerings(id,account_id,service_id,terms,price_minor,currency)
 values(o,a,svc,'Synthetic fixture only',0,'INR');
 insert into public.contacts(id,user_id,account_id,phone,name) values(ct,v,b,'+12025550192','Synthetic seeker contact');
 insert into public.whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship)
 values(b,sp,'patient',sp::text,'appointment_booking','self');
 insert into public.whatsmedi_action_executions(id,account_id,person_id,contact_id,actor_id,correlation_id,idempotency_key,fingerprint,request,consent,status,result,completed_at)
 values(r,b,sp,ct,sp,'ci-opd-positive','ci-opd-accepted-action','ci-opd-fixture','{}','{}','completed','{}',now());
 insert into public.whatsmedi_appointments(id,account_id,contact_id,person_id,provider_id,appointment_type,status,scheduled_at)
 values(ap,b,ct,sp,p,'consultation','confirmed',now());
 insert into public.whatsmedi_marketplace_matches(id,account_id,provider_account_id,person_id,offering_id,slot_id,slot_version,offering_version,provenance,expires_at,correlation_id)
 values(m,b,a,sp,o,sl,1,1,'{"source":"synthetic-ci"}',now()+interval '5 minutes','ci-opd-positive');
 insert into public.whatsmedi_provider_requests(id,appointment_id,match_id,slot_id,provider_id,provider_account_id,account_id,person_id,state,reservation_expires_at,correlation_id)
 values(r,ap,m,sl,p,a,b,sp,'accepted',now()+interval '5 minutes','ci-opd-positive');
 perform set_config('wm.fixture.owner',u::text,true);
 perform set_config('wm.fixture.provider_account',a::text,true);
 perform set_config('wm.fixture.seeker_account',b::text,true);
 perform set_config('wm.fixture.person',sp::text,true);
 perform set_config('wm.fixture.request',r::text,true);
 perform set_config('wm.fixture.provider',p::text,true);
 raise notice 'PASS: synthetic accepted appointment seeded under canonical constraints';
end;
$fixture$;
set local role service_role;
select set_config('request.jwt.claim.role','service_role',true);
select set_config('request.jwt.claims','{"role":"service_role"}',true);
do $owner$
declare
 a uuid:=current_setting('wm.fixture.provider_account')::uuid;
 u uuid:=current_setting('wm.fixture.owner')::uuid;
 r uuid:=current_setting('wm.fixture.request')::uuid;
 first_receipt jsonb; q uuid; called jsonb; result jsonb;
begin
 first_receipt:=public.whatsmedi_provider_queue_checkin(a,u,r,'ci-opd-checkin');
 if first_receipt->>'state' is distinct from 'WAITING' or first_receipt->>'tokenNumber' is distinct from '1' then raise exception 'Check-in receipt invalid'; end if;
 q:=(first_receipt->>'queueEntryId')::uuid;
 if q is null then raise exception 'Missing queue entry'; end if;
 if public.whatsmedi_provider_queue_checkin(a,u,r,'ci-opd-checkin') is distinct from first_receipt then raise exception 'Check-in replay changed'; end if;
 called:=public.whatsmedi_provider_queue_transition(a,u,q,'CALLED','ci-opd-call');
 if called->>'state' is distinct from 'CALLED' then raise exception 'Call failed'; end if;
 result:=public.whatsmedi_provider_queue_transition(a,u,q,'IN_SERVICE','ci-opd-start');
 if result->>'state' is distinct from 'IN_SERVICE' then raise exception 'Start failed'; end if;
 if public.whatsmedi_provider_queue_transition(a,u,q,'CALLED','ci-opd-call') is distinct from called then raise exception 'Historical transition replay changed'; end if;
 result:=public.whatsmedi_provider_queue_transition(a,u,q,'COMPLETED','ci-opd-complete');
 if result->>'state' is distinct from 'COMPLETED' then raise exception 'Completion failed'; end if;
 perform set_config('wm.fixture.queue',q::text,true);
 raise notice 'PASS: owner check-in, token, call, start, complete and replay';
end;
$owner$;
reset role;
do $readback$
declare
 a uuid:=current_setting('wm.fixture.provider_account')::uuid;
 r uuid:=current_setting('wm.fixture.request')::uuid;
 q uuid:=current_setting('wm.fixture.queue')::uuid;
 p uuid:=current_setting('wm.fixture.provider')::uuid;
 u uuid:=current_setting('wm.fixture.owner')::uuid;
begin
 if (select count(*) from public.whatsmedi_provider_queue_entries where request_id=r)<>1 or
    not exists(select 1 from public.whatsmedi_provider_queue_entries where id=q and request_id=r and provider_account_id=a and state='COMPLETED') then raise exception 'Queue persistence mismatch'; end if;
 if (select count(*) from public.whatsmedi_operational_commands where account_id=a and command_key in ('ci-opd-checkin','ci-opd-call','ci-opd-start','ci-opd-complete'))<>4 then raise exception 'Operational receipt count mismatch'; end if;
 if (select count(*) from public.whatsmedi_provider_whatsapp_outbox where account_id=a and provider_id=p and recipient_user_id=u and request_id=r and command_key in ('provider-queue-checkin:'||q::text,'provider-queue-transition:'||q::text||':CALLED','provider-queue-transition:'||q::text||':IN_SERVICE','provider-queue-transition:'||q::text||':COMPLETED'))<>4 then raise exception 'Provider outbox count mismatch'; end if;
 update public.whatsmedi_person_authorizations set status='revoked'
 where account_id=current_setting('wm.fixture.seeker_account')::uuid and person_id=current_setting('wm.fixture.person')::uuid and purpose='appointment_booking';
 raise notice 'PASS: persisted queue, command and provider outbox receipts';
end;
$readback$;
set local role service_role;
do $revoked$
begin
 begin
  perform public.whatsmedi_provider_queue_checkin(current_setting('wm.fixture.provider_account')::uuid,current_setting('wm.fixture.owner')::uuid,current_setting('wm.fixture.request')::uuid,'ci-opd-checkin');
  raise exception 'Revoked consent unexpectedly accepted';
 exception when insufficient_privilege then
  if sqlerrm <> 'Current booking authorization required' then raise; end if;
 end;
 raise notice 'PASS: revoked consent prevents replay';
end;
$revoked$;
reset role;
rollback;
