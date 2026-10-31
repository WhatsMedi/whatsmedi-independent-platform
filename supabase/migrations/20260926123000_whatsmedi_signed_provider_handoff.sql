-- Gate 2: existing identity/provider/command/audit objects only; Gate 1 unchanged.
begin;
create function public.whatsmedi_claim_provider_inbound(p_account uuid,p_contact uuid,p_conversation uuid,p_message text,p_phone_number_id text,p_sender_phone text,p_sender_user_id text)
returns jsonb language plpgsql security definer set search_path=pg_catalog,pg_temp as $$
declare actor uuid; command text:='provider-inbound:'||p_message; reason text; result jsonb;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||command,0));
 if not exists(select 1 from public.whatsapp_config where account_id=p_account and phone_number_id=p_phone_number_id and status='connected') then reason:='channel_account_mismatch';
 elsif not exists(select 1 from public.messages m join public.conversations c on c.id=m.conversation_id where c.id=p_conversation and c.account_id=p_account and c.contact_id=p_contact and m.message_id=p_message and m.sender_type='customer' and lower(trim(m.content_text))='/provider') then reason:='inbound_not_persisted';
 else
  select pr.user_id into actor from public.whatsmedi_wacrm_contact_mappings m
  join public.whatsmedi_whatsapp_identities w on w.id=m.whatsapp_identity_id and w.account_id=m.account_id and w.person_id=m.person_id and w.status='active'
  join public.whatsmedi_person_accounts pa on pa.account_id=m.account_id and pa.person_id=m.person_id and pa.status='active'
  join public.contacts c on c.id=m.wacrm_contact_id and c.account_id=m.account_id
  join public.whatsmedi_providers pr on pr.person_id=m.person_id and pr.account_id=m.account_id and pr.active
  join auth.users u on u.id=pr.user_id and u.phone_confirmed_at is not null
  join public.profiles profile on profile.user_id=u.id and profile.account_id=m.account_id and profile.account_role::text in ('owner','admin','agent')
  where m.account_id=p_account and m.wacrm_contact_id=p_contact
   and regexp_replace(u.phone,'[^0-9]','','g')=pr.verified_phone
   and ((nullif(p_sender_user_id,'') is not null and w.whatsapp_user_id=p_sender_user_id and c.wa_user_id=p_sender_user_id)
     or (nullif(p_sender_user_id,'') is null and nullif(p_sender_phone,'') is not null and w.phone_number=p_sender_phone and regexp_replace(c.phone,'[^0-9]','','g')=p_sender_phone))
   and coalesce('workspace:read'=any(public.whatsmedi_permissions(p_account,pr.user_id)),false);
  if actor is null then reason:='verified_provider_relationship_required';
  elsif exists(select 1 from public.whatsmedi_operational_commands where account_id=p_account and command_key=command) then reason:='replayed_inbound'; end if;
 end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,p_message,'gate2.provider.signed_inbound',jsonb_build_object('actorId',actor,'decision',case when reason is null then 'allowed' else 'denied' end,'reason',reason,'contactId',p_contact));
 if reason is not null then return jsonb_build_object('denied',reason); end if;
 result:=jsonb_build_object('userId',actor);
 insert into public.whatsmedi_operational_commands(account_id,command_key,actor_id,operation,payload,result)
 values(p_account,command,actor,'recognised_provider',jsonb_build_object('contactId',p_contact,'conversationId',p_conversation),result);
 return result;
end $$;
revoke all on function public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_claim_provider_inbound(uuid,uuid,uuid,text,text,text,text) to service_role;
notify pgrst,'reload schema';
commit;
