begin;
-- Intake state only. These records never grant identity, clinical consent,
-- organisation membership, provider verification or service entitlements.
create table public.whatsmedi_whatsapp_onboarding_sessions (
 id uuid primary key default gen_random_uuid(),
 account_id uuid not null references public.accounts(id),
 conversation_id uuid not null references public.conversations(id),
 contact_id uuid not null references public.contacts(id),
 version integer not null default 0 check(version>=0),
 session jsonb not null default '{}'::jsonb,
 updated_at timestamptz not null default now(),
 unique(account_id,conversation_id)
);
create table public.whatsmedi_whatsapp_onboarding_outbox (
 id uuid primary key default gen_random_uuid(),
 session_id uuid not null references public.whatsmedi_whatsapp_onboarding_sessions(id),
 inbound_message_id text not null,
 reply text not null check(length(reply)<=5000),
 template text not null,
 state text not null default 'queued' check(state in ('queued','suppressed')),
 created_at timestamptz not null default now(),
 unique(session_id,inbound_message_id)
);
alter table public.whatsmedi_whatsapp_onboarding_sessions enable row level security;
alter table public.whatsmedi_whatsapp_onboarding_outbox enable row level security;
revoke all on public.whatsmedi_whatsapp_onboarding_sessions,public.whatsmedi_whatsapp_onboarding_outbox from public,anon,authenticated;
grant all on public.whatsmedi_whatsapp_onboarding_sessions,public.whatsmedi_whatsapp_onboarding_outbox to service_role;

create function public.whatsmedi_whatsapp_onboarding_read(
 p_account uuid,p_conversation uuid,p_message text,p_phone_number_id text,p_sender_phone text,p_sender_user_id text,p_create boolean default false
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare c public.conversations%rowtype; s public.whatsmedi_whatsapp_onboarding_sessions%rowtype; m public.messages%rowtype; o public.whatsmedi_whatsapp_onboarding_outbox%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into c from public.conversations where id=p_conversation and account_id=p_account;
 if c.id is null or not exists(select 1 from public.whatsapp_config where account_id=p_account and phone_number_id=p_phone_number_id)
 or not exists(select 1 from public.contacts where id=c.contact_id and account_id=p_account and ((length(p_sender_phone)>0 and phone_normalized=p_sender_phone) or (length(p_sender_user_id)>0 and wa_user_id=p_sender_user_id)))
 then raise exception 'Owned inbound channel required' using errcode='42501'; end if;
 select * into m from public.messages where conversation_id=c.id and message_id=p_message and sender_type='customer' and content_type='text';
 if m.id is null then raise exception 'Persisted text inbound required' using errcode='42501'; end if;
 if p_create then
  insert into public.whatsmedi_whatsapp_onboarding_sessions(account_id,conversation_id,contact_id) values(p_account,c.id,c.contact_id) on conflict(account_id,conversation_id) do nothing;
 end if;
 select * into s from public.whatsmedi_whatsapp_onboarding_sessions where account_id=p_account and conversation_id=c.id;
 if s.id is null then return null; end if;
 select * into o from public.whatsmedi_whatsapp_onboarding_outbox where session_id=s.id and inbound_message_id=p_message;
 return jsonb_build_object('id',s.id,'version',s.version,'session',s.session,'text',m.content_text,'duplicate',o.id is not null,'outboxId',o.id,'reply',o.reply);
end $$;

create function public.whatsmedi_whatsapp_onboarding_commit(
 p_account uuid,p_conversation uuid,p_message text,p_version integer,p_session jsonb,p_reply text,p_template text
) returns jsonb language plpgsql security definer set search_path=pg_catalog,public as $$
declare s public.whatsmedi_whatsapp_onboarding_sessions%rowtype; o public.whatsmedi_whatsapp_onboarding_outbox%rowtype;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Service boundary required' using errcode='42501'; end if;
 select * into s from public.whatsmedi_whatsapp_onboarding_sessions where account_id=p_account and conversation_id=p_conversation for update;
 if s.id is null or not exists(select 1 from public.messages where conversation_id=p_conversation and message_id=p_message and sender_type='customer' and content_type='text')
 then raise exception 'Persisted onboarding inbound required' using errcode='42501'; end if;
 select * into o from public.whatsmedi_whatsapp_onboarding_outbox where session_id=s.id and inbound_message_id=p_message;
 if o.id is not null then return jsonb_build_object('outboxId',o.id,'duplicate',true,'state',o.state); end if;
 if s.version<>p_version then raise exception 'Onboarding state changed; reload before retry' using errcode='40001'; end if;
 if p_session->>'id' is distinct from s.id::text or p_session->>'tenantId' is distinct from p_account::text
 or jsonb_typeof(p_session) is distinct from 'object' or octet_length(p_session::text)>30000
 or not coalesce(p_session->>'state' in ('FIRST_CONTACT','WELCOME','NAME','LANGUAGE','ROLE','CONSENT','ROLE_DETAILS','REVIEW','ONBOARDING_RECORDED','VERIFY_PENDING','DECLINED','OPTED_OUT'),false)
 or p_reply is null or length(p_reply) not between 1 and 5000 or p_template is null
 then raise exception 'Invalid onboarding state' using errcode='22023'; end if;
 update public.whatsmedi_whatsapp_onboarding_sessions set session=p_session,version=version+1,updated_at=now() where id=s.id;
 if p_session->>'state' in ('OPTED_OUT','DECLINED') then
  update public.whatsmedi_whatsapp_onboarding_outbox set state='suppressed' where session_id=s.id and state='queued';
 end if;
 insert into public.whatsmedi_whatsapp_onboarding_outbox(session_id,inbound_message_id,reply,template,state)
 values(s.id,p_message,p_reply,p_template,case when p_template='no_send' then 'suppressed' else 'queued' end) returning * into o;
 return jsonb_build_object('outboxId',o.id,'duplicate',false,'state',o.state);
end $$;
revoke all on function public.whatsmedi_whatsapp_onboarding_read(uuid,uuid,text,text,text,text,boolean),public.whatsmedi_whatsapp_onboarding_commit(uuid,uuid,text,integer,jsonb,text,text) from public,anon,authenticated;
grant execute on function public.whatsmedi_whatsapp_onboarding_read(uuid,uuid,text,text,text,text,boolean),public.whatsmedi_whatsapp_onboarding_commit(uuid,uuid,text,integer,jsonb,text,text) to service_role;
notify pgrst,'reload schema';
commit;
