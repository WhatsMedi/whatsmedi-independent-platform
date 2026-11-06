begin;
create or replace function public.whatsmedi_seeker_person_claim_existing(p_account uuid,p_person uuid,p_key text)
returns jsonb language plpgsql security definer set search_path=public,pg_catalog as $$
declare v_user uuid:=auth.uid(); v_phone text; v_binding public.whatsmedi_seeker_person_bindings%rowtype; v_contact_id uuid; v_role text;
begin
 if v_user is null then raise exception 'Authenticated seeker required' using errcode='42501'; end if;
 if p_key is null or length(p_key)<8 then raise exception 'Invalid claim key' using errcode='22023'; end if;
 select regexp_replace(coalesce(phone,''),'[^0-9]','','g'),coalesce(raw_app_meta_data->>'role','') into v_phone,v_role from auth.users where id=v_user and phone_confirmed_at is not null;
 if v_role <> 'seeker' then raise exception 'Seeker role required' using errcode='42501'; end if;
 if exists(select 1 from public.profiles where user_id=v_user and account_id=p_account) then raise exception 'Provider or staff identity cannot claim seeker person' using errcode='42501'; end if;
 if v_phone is null or v_phone='' then raise exception 'Verified phone required' using errcode='42501'; end if;
 select c.id into v_contact_id from public.whatsmedi_contact_mappings m join public.contacts c on c.id=m.external_contact_id::uuid where m.account_id=p_account and m.person_id=p_person and c.account_id=p_account and c.phone_normalized=v_phone limit 1;
 if v_contact_id is null then raise exception 'Verified contact mismatch' using errcode='42501'; end if;
 if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active') then raise exception 'Person outside account' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_seeker_person_bindings where account_id=p_account and person_id=p_person and status='active') then raise exception 'Person already claimed' using errcode='42501'; end if;
 insert into public.whatsmedi_seeker_person_bindings(account_id,user_id,person_id,relationship,provenance,consent_version,created_by) values(p_account,v_user,p_person,'self','verified_phone_claim','claim-v1',v_user) returning * into v_binding;
 insert into public.whatsmedi_seeker_person_binding_audit(binding_id,account_id,user_id,person_id,purpose,event,metadata) values(v_binding.id,p_account,v_user,p_person,'appointment_booking','claimed',jsonb_build_object('verification','auth_phone_confirmed','contactId',v_contact_id,'claimKey',p_key));
 return jsonb_build_object('bindingId',v_binding.id,'accountId',p_account,'authUserId',v_user,'personId',p_person,'samePerson',true,'newPersonCreated',false);
end; $$;
revoke all on function public.whatsmedi_seeker_person_claim_existing(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_seeker_person_claim_existing(uuid,uuid,text) to authenticated;
commit;
