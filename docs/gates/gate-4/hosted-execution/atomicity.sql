begin;
select set_config('request.jwt.claim.role','service_role',true);
do $probe$
declare request jsonb:='{"accountId":"872c3961-9ea5-4f28-b9a6-21e52965218f","personId":"0104f30f-903a-476c-ae58-cfad0d445ab0","contactId":"98cb5930-5d48-4046-974e-07ac01812102","actorId":"0104f30f-903a-476c-ae58-cfad0d445ab0","actionId":"appointment.create","correlationId":"gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70","idempotencyKey":"gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70","userConfirmed":true,"input":{"workflow":"gate4","providerId":"a6d8da7a-0f30-4ffd-9c18-f665b25392d7","serviceId":"9fa1ec73-14e0-448c-b925-e73559ae00f2","scheduledAt":"2026-09-01T10:00:00Z","appointmentType":"SYNTHETIC rollback probe"}}'::jsonb; claim jsonb; execution uuid; result jsonb; denied boolean; failed boolean;
begin
 claim:=public.claim_whatsmedi_action(request,'gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70');
 execution:=(claim->>'id')::uuid;
 if claim->>'state'<>'claimed' then raise exception 'Fresh rollback-only claim required'; end if;
 result:=jsonb_build_object('actionId','appointment.create','correlationId',request->>'correlationId','idempotencyKey',request->>'idempotencyKey','status','completed','audit',jsonb_build_object('accountId',request->>'accountId','personId',request->>'personId'),'data',jsonb_build_object('appointmentId',execution,'providerId',request->'input'->>'providerId','personId',request->>'personId','status','pending'));
 denied:=false;
 begin perform public.finish_whatsmedi_gate4_action(execution,result,'[]'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Fabricated success was accepted'; end if;
 perform public.create_whatsmedi_gate4_appointment(execution);
 denied:=false;
 begin perform public.finish_whatsmedi_gate4_action(execution,jsonb_set(result,'{data,status}','"confirmed"'),'[]'); exception when insufficient_privilege then denied:=true; end;
 if not denied then raise exception 'Fabricated provider confirmation was accepted'; end if;
 insert into public.whatsmedi_crm_actions(id,account_id,contact_id,action_type,title,status,metadata) values(execution,(request->>'accountId')::uuid,(request->>'contactId')::uuid,'provider_confirmation','SYNTHETIC rollback-only constraint collision','open','{"gate":"4","rollbackOnly":true}');
 failed:=false;
 begin perform public.finish_whatsmedi_gate4_action(execution,result,'[]'); exception when unique_violation then failed:=true; end;
 if not failed then raise exception 'Expected finalization constraint failure absent'; end if;
 if (select status from public.whatsmedi_action_executions where id=execution)<>'executing' or exists(select 1 from public.whatsmedi_follow_ups where id=execution) or exists(select 1 from public.whatsmedi_health_events where id=execution) or exists(select 1 from public.whatsmedi_ai_audit where account_id=(request->>'accountId')::uuid and correlation_id=request->>'correlationId' and action='healthcare.action.finished') then raise exception 'Failed finalizer leaked a partial result'; end if;
 if public.claim_whatsmedi_action(request,'gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70')->>'state'<>'in_progress' then raise exception 'Ambiguous claim was retried'; end if;
 delete from public.whatsmedi_crm_actions where id=execution and account_id=(request->>'accountId')::uuid;
 perform public.finish_whatsmedi_gate4_action(execution,result,'[]');
 if (select status from public.whatsmedi_action_executions where id=execution)<>'completed' or not exists(select 1 from public.whatsmedi_follow_ups where id=execution) or not exists(select 1 from public.whatsmedi_health_events where id=execution) or not exists(select 1 from public.whatsmedi_crm_actions where id=execution) then raise exception 'Complete graph not established before outer rollback'; end if;
end $probe$;
rollback;
select jsonb_build_object('status','PASS','key','gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70','fabricated_success_denied',true,'fabricated_confirmation_denied',true,'failed_finalizer_atomic',true,'ambiguous_claim_in_progress',true,'completed_graph_outer_rollback',true,'remaining',(select count(*) from public.whatsmedi_action_executions where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'::uuid and idempotency_key='gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70')+(select count(*) from public.whatsmedi_ai_audit where account_id='872c3961-9ea5-4f28-b9a6-21e52965218f'::uuid and correlation_id='gate4-20260927:rollback:5ab9959c-18ff-4538-a04d-ad2542f1bf70')) as verification;
