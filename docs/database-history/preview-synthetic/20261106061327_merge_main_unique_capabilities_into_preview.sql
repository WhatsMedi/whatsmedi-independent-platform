begin;
create table public.whatsmedi_operational_roles (
  code text not null,
  permissions text[] not null,
  constraint whatsmedi_operational_roles_pkey PRIMARY KEY (code)
);
alter table public.whatsmedi_operational_roles enable row level security;
create table public.whatsmedi_staff_roles (
  account_id uuid not null,
  user_id uuid not null,
  role text not null,
  constraint whatsmedi_staff_roles_pkey PRIMARY KEY (account_id, user_id),
  constraint whatsmedi_staff_roles_role_check CHECK (role <> ALL (ARRAY['owner'::text, 'admin'::text])),
  constraint whatsmedi_staff_roles_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id),
  constraint whatsmedi_staff_roles_role_fkey FOREIGN KEY (role) REFERENCES whatsmedi_operational_roles(code),
  constraint whatsmedi_staff_roles_user_id_fkey FOREIGN KEY (user_id) REFERENCES auth.users(id)
);
alter table public.whatsmedi_staff_roles enable row level security;
create table public.whatsmedi_provider_credentials (
  id uuid default gen_random_uuid() not null,
  account_id uuid not null,
  provider_id uuid not null,
  credential_type text not null,
  private_reference text not null,
  status text default 'pending_review'::text not null,
  submitted_at timestamp with time zone default now() not null,
  verified_at timestamp with time zone,
  verified_by uuid,
  review_status text default 'pending_review'::text not null,
  constraint whatsmedi_provider_credentials_pkey PRIMARY KEY (id),
  constraint whatsmedi_provider_credentials_provider_id_credential_type_key UNIQUE (provider_id, credential_type),
  constraint whatsmedi_provider_credentials_private_reference_check CHECK (length(TRIM(BOTH FROM private_reference)) > 0),
  constraint whatsmedi_provider_credentials_review_status_check CHECK (review_status = ANY (ARRAY['pending_review'::text, 'approved'::text, 'rejected'::text, 'correction_requested'::text, 'expired'::text])),
  constraint whatsmedi_provider_credentials_status_check CHECK (status = ANY (ARRAY['pending_review'::text, 'verified'::text, 'rejected'::text])),
  constraint whatsmedi_provider_credentials_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id),
  constraint whatsmedi_provider_credentials_account_id_provider_id_fkey FOREIGN KEY (account_id, provider_id) REFERENCES whatsmedi_providers(account_id, id),
  constraint whatsmedi_provider_credentials_verified_by_fkey FOREIGN KEY (verified_by) REFERENCES auth.users(id)
);
alter table public.whatsmedi_provider_credentials enable row level security;
create table public.whatsmedi_provider_credential_documents (
  id uuid default gen_random_uuid() not null,
  account_id uuid not null,
  provider_id uuid not null,
  credential_type text not null,
  storage_key text not null,
  mime text not null,
  bytes integer not null,
  sha256 text not null,
  status text default 'pending_review'::text not null,
  submitted_by uuid not null,
  submitted_at timestamp with time zone default now() not null,
  reviewed_by uuid,
  reviewed_at timestamp with time zone,
  reviewer_reason text,
  constraint whatsmedi_provider_credential_documents_pkey PRIMARY KEY (id),
  constraint whatsmedi_provider_credential_documents_storage_key_key UNIQUE (storage_key),
  constraint whatsmedi_provider_credential_documents_bytes_check CHECK (bytes >= 4 AND bytes <= 5242880),
  constraint whatsmedi_provider_credential_documents_mime_check CHECK (mime = ANY (ARRAY['application/pdf'::text, 'image/png'::text, 'image/jpeg'::text])),
  constraint whatsmedi_provider_credential_documents_sha256_check CHECK (sha256 ~ '^[a-f0-9]{64}$'::text),
  constraint whatsmedi_provider_credential_documents_status_check CHECK (status = ANY (ARRAY['pending_review'::text, 'approved'::text, 'rejected'::text, 'correction_requested'::text, 'expired'::text, 'superseded'::text])),
  constraint whatsmedi_provider_credential_documents_storage_key_check CHECK (storage_key !~ '(^/|://|(^|/)[.][.](/|$))'::text),
  constraint whatsmedi_provider_credential_docum_account_id_provider_id_fkey FOREIGN KEY (account_id, provider_id) REFERENCES whatsmedi_providers(account_id, id),
  constraint whatsmedi_provider_credential_documents_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id),
  constraint whatsmedi_provider_credential_documents_reviewed_by_fkey FOREIGN KEY (reviewed_by) REFERENCES auth.users(id),
  constraint whatsmedi_provider_credential_documents_submitted_by_fkey FOREIGN KEY (submitted_by) REFERENCES auth.users(id)
);
CREATE UNIQUE INDEX whatsmedi_provider_credential_current ON public.whatsmedi_provider_credential_documents USING btree (provider_id, credential_type) WHERE (status = ANY (ARRAY['pending_review'::text, 'approved'::text]));
alter table public.whatsmedi_provider_credential_documents enable row level security;
create table public.whatsmedi_provider_handoffs (
  token_hash text not null,
  account_id uuid not null,
  actor_id uuid not null,
  destination text not null,
  expires_at timestamp with time zone not null,
  used_at timestamp with time zone,
  correlation_id text not null,
  constraint whatsmedi_provider_handoffs_pkey PRIMARY KEY (token_hash),
  constraint whatsmedi_provider_handoffs_destination_check CHECK (destination = ANY (ARRAY['/provider'::text, '/provider/patients'::text, '/provider/appointments'::text, '/provider/follow-ups'::text])),
  constraint whatsmedi_provider_handoffs_token_hash_check CHECK (length(token_hash) = 64),
  constraint whatsmedi_provider_handoffs_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id),
  constraint whatsmedi_provider_handoffs_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id)
);
alter table public.whatsmedi_provider_handoffs enable row level security;
create table public.whatsmedi_care_circles (
  id uuid default gen_random_uuid() not null,
  owner_account_id uuid not null,
  owner_provider_id uuid not null,
  name text not null,
  description text default ''::text not null,
  branding jsonb default '{}'::jsonb not null,
  status text default 'active'::text not null,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint whatsmedi_care_circles_pkey PRIMARY KEY (id),
  constraint whatsmedi_care_circles_owner_provider_id_key UNIQUE (owner_provider_id),
  constraint whatsmedi_care_circles_branding_check CHECK (jsonb_typeof(branding) = 'object'::text),
  constraint whatsmedi_care_circles_description_check CHECK (length(description) <= 1000),
  constraint whatsmedi_care_circles_name_check CHECK (length(TRIM(BOTH FROM name)) >= 2 AND length(TRIM(BOTH FROM name)) <= 120),
  constraint whatsmedi_care_circles_status_check CHECK (status = ANY (ARRAY['active'::text, 'paused'::text])),
  constraint whatsmedi_care_circles_owner_account_id_fkey FOREIGN KEY (owner_account_id) REFERENCES accounts(id),
  constraint whatsmedi_care_circles_owner_account_id_owner_provider_id_fkey FOREIGN KEY (owner_account_id, owner_provider_id) REFERENCES whatsmedi_providers(account_id, id)
);
alter table public.whatsmedi_care_circles enable row level security;
create table public.whatsmedi_care_circle_memberships (
  id uuid default gen_random_uuid() not null,
  care_circle_id uuid not null,
  member_account_id uuid not null,
  member_provider_id uuid not null,
  role text not null,
  joined_at timestamp with time zone default now() not null,
  left_at timestamp with time zone,
  constraint whatsmedi_care_circle_memberships_pkey PRIMARY KEY (id),
  constraint whatsmedi_care_circle_members_care_circle_id_member_provide_key UNIQUE (care_circle_id, member_provider_id),
  constraint whatsmedi_care_circle_memberships_role_check CHECK (role = ANY (ARRAY['owner'::text, 'member'::text])),
  constraint whatsmedi_care_circle_members_member_account_id_member_pro_fkey FOREIGN KEY (member_account_id, member_provider_id) REFERENCES whatsmedi_providers(account_id, id),
  constraint whatsmedi_care_circle_memberships_care_circle_id_fkey FOREIGN KEY (care_circle_id) REFERENCES whatsmedi_care_circles(id) ON DELETE RESTRICT,
  constraint whatsmedi_care_circle_memberships_member_account_id_fkey FOREIGN KEY (member_account_id) REFERENCES accounts(id)
);
CREATE UNIQUE INDEX whatsmedi_care_circle_active_member ON public.whatsmedi_care_circle_memberships USING btree (care_circle_id, member_provider_id) WHERE (left_at IS NULL);
alter table public.whatsmedi_care_circle_memberships enable row level security;
create table public.whatsmedi_care_circle_invitations (
  id uuid default gen_random_uuid() not null,
  care_circle_id uuid not null,
  invited_account_id uuid not null,
  invited_provider_id uuid not null,
  invited_by uuid not null,
  status text default 'pending'::text not null,
  created_at timestamp with time zone default now() not null,
  decided_at timestamp with time zone,
  decision_reason text,
  constraint whatsmedi_care_circle_invitations_pkey PRIMARY KEY (id),
  constraint whatsmedi_care_circle_invitations_status_check CHECK (status = ANY (ARRAY['pending'::text, 'accepted'::text, 'declined'::text, 'revoked'::text])),
  constraint whatsmedi_care_circle_invitat_invited_account_id_invited_p_fkey FOREIGN KEY (invited_account_id, invited_provider_id) REFERENCES whatsmedi_providers(account_id, id),
  constraint whatsmedi_care_circle_invitations_care_circle_id_fkey FOREIGN KEY (care_circle_id) REFERENCES whatsmedi_care_circles(id) ON DELETE RESTRICT,
  constraint whatsmedi_care_circle_invitations_invited_account_id_fkey FOREIGN KEY (invited_account_id) REFERENCES accounts(id),
  constraint whatsmedi_care_circle_invitations_invited_by_fkey FOREIGN KEY (invited_by) REFERENCES auth.users(id)
);
CREATE UNIQUE INDEX whatsmedi_care_circle_pending_invite ON public.whatsmedi_care_circle_invitations USING btree (care_circle_id, invited_provider_id) WHERE (status = 'pending'::text);
alter table public.whatsmedi_care_circle_invitations enable row level security;
create table public.whatsmedi_integration_events (
  account_id uuid not null,
  event_id text not null,
  event_type text not null,
  entity_type text not null,
  entity_id text not null,
  status text default 'processing'::text not null,
  request_id text,
  contact_id uuid,
  deal_id uuid,
  payload_summary jsonb default '{}'::jsonb not null,
  received_at timestamp with time zone default now() not null,
  processed_at timestamp with time zone,
  last_error text,
  constraint whatsmedi_integration_events_pkey PRIMARY KEY (account_id, event_id),
  constraint whatsmedi_integration_events_status_check CHECK (status = ANY (ARRAY['processing'::text, 'processed'::text, 'failed'::text])),
  constraint whatsmedi_integration_events_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
  constraint whatsmedi_integration_events_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
  constraint whatsmedi_integration_events_deal_id_fkey FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL
);
CREATE INDEX idx_whatsmedi_integration_events_account_received ON public.whatsmedi_integration_events USING btree (account_id, received_at DESC);
CREATE INDEX idx_whatsmedi_integration_events_request ON public.whatsmedi_integration_events USING btree (account_id, request_id) WHERE (request_id IS NOT NULL);
alter table public.whatsmedi_integration_events enable row level security;
create table public.whatsmedi_pharmacy_documents (
  id uuid default gen_random_uuid() not null,
  account_id uuid not null,
  upload_session_id text not null,
  request_id text,
  storage_path text not null,
  original_filename text not null,
  mime_type text not null,
  byte_size integer not null,
  sha256 text not null,
  created_at timestamp with time zone default now() not null,
  constraint whatsmedi_pharmacy_documents_pkey PRIMARY KEY (id),
  constraint whatsmedi_pharmacy_documents_storage_path_key UNIQUE (storage_path),
  constraint whatsmedi_pharmacy_documents_byte_size_check CHECK (byte_size > 0),
  constraint whatsmedi_pharmacy_documents_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE
);
CREATE INDEX idx_whatsmedi_documents_request ON public.whatsmedi_pharmacy_documents USING btree (account_id, request_id) WHERE (request_id IS NOT NULL);
CREATE UNIQUE INDEX idx_whatsmedi_document_session_hash ON public.whatsmedi_pharmacy_documents USING btree (account_id, upload_session_id, sha256);
alter table public.whatsmedi_pharmacy_documents enable row level security;
create table public.whatsmedi_pharmacy_intake_requests (
  account_id uuid not null,
  request_id text not null,
  client_request_id text,
  customer_name text,
  mobile_e164 text not null,
  location_text text not null,
  request_type text not null,
  medicine_list_text text,
  prescription_document_ids uuid[] default '{}'::uuid[] not null,
  source text,
  consent_version text default 'pharmacy-request-v1'::text not null,
  consent_at timestamp with time zone default now() not null,
  status text default 'RECEIVED'::text not null,
  crm_event_id text,
  crm_contact_id uuid,
  crm_deal_id uuid,
  last_error text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint whatsmedi_pharmacy_intake_requests_pkey PRIMARY KEY (account_id, request_id),
  constraint whatsmedi_pharmacy_intake_requests_request_type_check CHECK (request_type = ANY (ARRAY['medicine_list'::text, 'prescription'::text, 'mixed'::text])),
  constraint whatsmedi_pharmacy_intake_requests_status_check CHECK (status = ANY (ARRAY['RECEIVED'::text, 'CRM_CREATED'::text, 'FAILED'::text, 'CANCELLED'::text])),
  constraint whatsmedi_pharmacy_intake_requests_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
  constraint whatsmedi_pharmacy_intake_requests_crm_contact_id_fkey FOREIGN KEY (crm_contact_id) REFERENCES contacts(id) ON DELETE SET NULL,
  constraint whatsmedi_pharmacy_intake_requests_crm_deal_id_fkey FOREIGN KEY (crm_deal_id) REFERENCES deals(id) ON DELETE SET NULL
);
CREATE INDEX idx_whatsmedi_intake_account_created ON public.whatsmedi_pharmacy_intake_requests USING btree (account_id, created_at DESC);
CREATE INDEX idx_whatsmedi_intake_mobile ON public.whatsmedi_pharmacy_intake_requests USING btree (account_id, mobile_e164, created_at DESC);
CREATE UNIQUE INDEX idx_whatsmedi_intake_client_request ON public.whatsmedi_pharmacy_intake_requests USING btree (account_id, client_request_id) WHERE (client_request_id IS NOT NULL);
alter table public.whatsmedi_pharmacy_intake_requests enable row level security;
create table public.whatsmedi_pharmacy_requests (
  account_id uuid not null,
  request_id text not null,
  contact_id uuid not null,
  deal_id uuid,
  quote_id text,
  order_id text,
  state text default 'REQUESTED'::text not null,
  location_text text,
  item_count integer default 0 not null,
  last_event_id text,
  created_at timestamp with time zone default now() not null,
  updated_at timestamp with time zone default now() not null,
  constraint whatsmedi_pharmacy_requests_pkey PRIMARY KEY (account_id, request_id),
  constraint whatsmedi_pharmacy_requests_item_count_check CHECK (item_count >= 0),
  constraint whatsmedi_pharmacy_requests_account_id_fkey FOREIGN KEY (account_id) REFERENCES accounts(id) ON DELETE CASCADE,
  constraint whatsmedi_pharmacy_requests_contact_id_fkey FOREIGN KEY (contact_id) REFERENCES contacts(id) ON DELETE RESTRICT,
  constraint whatsmedi_pharmacy_requests_deal_id_fkey FOREIGN KEY (deal_id) REFERENCES deals(id) ON DELETE SET NULL
);
CREATE INDEX idx_whatsmedi_pharmacy_requests_contact ON public.whatsmedi_pharmacy_requests USING btree (account_id, contact_id, updated_at DESC);
CREATE UNIQUE INDEX idx_whatsmedi_pharmacy_requests_order ON public.whatsmedi_pharmacy_requests USING btree (account_id, order_id) WHERE (order_id IS NOT NULL);
CREATE UNIQUE INDEX idx_whatsmedi_pharmacy_requests_quote ON public.whatsmedi_pharmacy_requests USING btree (account_id, quote_id) WHERE (quote_id IS NOT NULL);
alter table public.whatsmedi_pharmacy_requests enable row level security;
create table public.whatsmedi_value_events (
  id uuid default gen_random_uuid() not null,
  account_id uuid not null,
  organisation_id uuid not null,
  provider_id uuid,
  person_id uuid,
  journey_id uuid,
  operational_event_id uuid not null,
  event_type text not null,
  source text not null,
  occurred_at timestamp with time zone not null,
  actor_id uuid not null,
  correlation_id text not null,
  attribution_method text not null,
  value numeric,
  currency text,
  evidence jsonb not null,
  constraint whatsmedi_value_events_pkey PRIMARY KEY (id),
  constraint whatsmedi_value_events_operational_event_id_key UNIQUE (operational_event_id),
  constraint whatsmedi_value_events_attribution_method_check CHECK (attribution_method = ANY (ARRAY['recorded_activity'::text, 'platform_message'::text])),
  constraint whatsmedi_value_events_check CHECK (value IS NULL AND currency IS NULL),
  constraint whatsmedi_value_events_check1 CHECK (attribution_method = 'platform_message'::text AND event_type = 'communication.sent'::text OR attribution_method = 'recorded_activity'::text AND (event_type = ANY (ARRAY['appointment.created'::text, 'appointment.completed'::text, 'followup.created'::text, 'followup.completed'::text]))),
  constraint whatsmedi_value_events_event_type_check CHECK (event_type = ANY (ARRAY['communication.sent'::text, 'patient.acquired'::text, 'patient.engaged'::text, 'appointment.created'::text, 'appointment.completed'::text, 'followup.created'::text, 'followup.completed'::text, 'followup.automated'::text, 'patient.reengaged'::text, 'referral.created'::text, 'transaction.completed'::text, 'workflow.automated'::text, 'staff_time.saved'::text, 'ai.action.completed'::text, 'revenue.influenced'::text])),
  constraint whatsmedi_value_events_account_id_journey_id_fkey FOREIGN KEY (account_id, journey_id) REFERENCES whatsmedi_journeys(account_id, id),
  constraint whatsmedi_value_events_account_id_organisation_id_fkey FOREIGN KEY (account_id, organisation_id) REFERENCES whatsmedi_organisations(account_id, id),
  constraint whatsmedi_value_events_account_id_person_id_fkey FOREIGN KEY (account_id, person_id) REFERENCES whatsmedi_person_accounts(account_id, person_id),
  constraint whatsmedi_value_events_account_id_provider_id_fkey FOREIGN KEY (account_id, provider_id) REFERENCES whatsmedi_providers(account_id, id),
  constraint whatsmedi_value_events_actor_id_fkey FOREIGN KEY (actor_id) REFERENCES auth.users(id),
  constraint whatsmedi_value_events_operational_event_id_fkey FOREIGN KEY (operational_event_id) REFERENCES whatsmedi_health_events(id)
);
alter table public.whatsmedi_value_events enable row level security;
CREATE OR REPLACE FUNCTION public.whatsmedi_attribute_event()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare typ text; method text:='recorded_activity'; org uuid; prov uuid; journey uuid; event_id uuid;
begin
 if new.event_type='gate2.transition' then
  typ:=case new.title when 'ACTION_PENDING' then 'appointment.created' when 'ACTION_COMPLETED' then 'appointment.completed' when 'FOLLOW_UP_DUE' then 'followup.created' when 'FOLLOW_UP_COMPLETED' then 'followup.completed' end;
 elsif new.event_type='gate2.communication_result' and new.metadata->>'status'='sent' then
  if not exists(select 1 from public.whatsmedi_journey_communications c join public.messages m on m.id=c.message_id
    where c.account_id=new.account_id and c.id=(new.metadata->>'communicationId')::uuid and c.status='sent' and m.status in ('sent','delivered','read')) then return new; end if;
  typ:='communication.sent'; method:='platform_message';
 end if;
 if typ is null then return new; end if;
 journey:=(new.metadata->>'journeyId')::uuid;
 select id into org from public.whatsmedi_organisations where account_id=new.account_id;
 if org is null or journey is null then return new; end if;
 select s.provider_id into prov from public.whatsmedi_journeys j join public.whatsmedi_services s on s.id=j.service_id where j.id=journey and j.account_id=new.account_id;
 insert into public.whatsmedi_value_events(account_id,organisation_id,provider_id,person_id,journey_id,operational_event_id,event_type,source,occurred_at,actor_id,correlation_id,attribution_method,evidence)
 values(new.account_id,org,prov,new.person_id,journey,new.id,typ,'whatsmedi_health_events',new.occurred_at,new.recorded_by,new.metadata->>'commandKey',method,jsonb_build_object('healthEventId',new.id,'externalConfirmation',false))
 on conflict(operational_event_id) do nothing returning id into event_id;
 if event_id is not null then insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
 values(new.account_id,new.metadata->>'commandKey','gate2.value.created',jsonb_build_object('actorId',new.recorded_by,'valueEventId',event_id,'method',method,'journeyId',journey)); end if;
 return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_care_circle_create(p_account uuid, p_actor uuid, p_name text, p_description text, p_branding jsonb DEFAULT '{}'::jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare owner_provider uuid; circle uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 select id into owner_provider from public.whatsmedi_providers where account_id=p_account and user_id=p_actor;
 if owner_provider is null then raise exception 'Owned provider required' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_care_circles where owner_provider_id=owner_provider) then raise exception 'CareCircle already exists for this provider' using errcode='23505'; end if;
 insert into public.whatsmedi_care_circles(owner_account_id,owner_provider_id,name,description,branding) values(p_account,owner_provider,trim(p_name),coalesce(trim(p_description),''),coalesce(p_branding,'{}'::jsonb)) returning id into circle;
 insert into public.whatsmedi_care_circle_memberships(care_circle_id,member_account_id,member_provider_id,role) values(circle,p_account,owner_provider,'owner');
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.created',jsonb_build_object('actorId',p_actor,'careCircleId',circle,'ownerProviderId',owner_provider));
 return jsonb_build_object('careCircleId',circle,'status','active');
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_care_circle_decide(p_account uuid, p_actor uuid, p_invitation uuid, p_decision text, p_reason text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare invitation public.whatsmedi_care_circle_invitations%rowtype;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 select * into invitation from public.whatsmedi_care_circle_invitations where id=p_invitation and invited_account_id=p_account for update;
 if invitation.id is null or not exists(select 1 from public.whatsmedi_providers where id=invitation.invited_provider_id and account_id=p_account and user_id=p_actor) then raise exception 'Invitation access denied' using errcode='42501'; end if;
 if invitation.status <> 'pending' or p_decision not in ('accept','decline') then raise exception 'Pending invitation decision required' using errcode='22023'; end if;
 update public.whatsmedi_care_circle_invitations set status=case when p_decision='accept' then 'accepted' else 'declined' end,decided_at=now(),decision_reason=nullif(trim(p_reason),'') where id=invitation.id;
 if p_decision='accept' then insert into public.whatsmedi_care_circle_memberships(care_circle_id,member_account_id,member_provider_id,role) values(invitation.care_circle_id,p_account,invitation.invited_provider_id,'member') on conflict(care_circle_id,member_provider_id) do update set left_at=null,joined_at=now(),role='member'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.invitation.'||case when p_decision='accept' then 'accepted' else 'declined' end,jsonb_build_object('actorId',p_actor,'careCircleId',invitation.care_circle_id,'invitationId',invitation.id,'reason',nullif(trim(p_reason),'')));
 return jsonb_build_object('invitationId',invitation.id,'status',case when p_decision='accept' then 'accepted' else 'declined' end);
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_care_circle_invite(p_account uuid, p_actor uuid, p_circle uuid, p_target uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare target_account uuid; invite uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_account_id=p_account and owner_provider_id in (select id from public.whatsmedi_providers where account_id=p_account and user_id=p_actor)) then raise exception 'CareCircle owner required' using errcode='42501'; end if;
 select account_id into target_account from public.whatsmedi_providers where id=p_target;
 if target_account is null or target_account=p_account then raise exception 'Independent eligible provider required' using errcode='22023'; end if;
 if not exists(select 1 from public.whatsmedi_provider_activation_profiles where account_id=target_account and provider_id=p_target and verification_status='verified' and lifecycle_state <> 'paused') then raise exception 'Explicit provider verification required' using errcode='42501'; end if;
 if exists(select 1 from public.whatsmedi_care_circle_memberships where care_circle_id=p_circle and member_provider_id=p_target and left_at is null) then raise exception 'Provider is already a member' using errcode='23505'; end if;
 insert into public.whatsmedi_care_circle_invitations(care_circle_id,invited_account_id,invited_provider_id,invited_by) values(p_circle,target_account,p_target,p_actor) returning id into invite;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'carecircle.invited',jsonb_build_object('actorId',p_actor,'careCircleId',p_circle,'targetProviderId',p_target,'invitationId',invite));
 return jsonb_build_object('invitationId',invite,'status','pending');
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_care_circle_remove_member(p_account uuid, p_actor uuid, p_circle uuid, p_member uuid, p_voluntary boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare member_account uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if p_voluntary then
  if not exists(select 1 from public.whatsmedi_providers where id=p_member and account_id=p_account and user_id=p_actor) then raise exception 'Own provider required' using errcode='42501'; end if;
 else
  if not exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_account_id=p_account and owner_provider_id in (select id from public.whatsmedi_providers where account_id=p_account and user_id=p_actor)) then raise exception 'CareCircle owner required' using errcode='42501'; end if;
 end if;
 if exists(select 1 from public.whatsmedi_care_circles where id=p_circle and owner_provider_id=p_member) then raise exception 'CareCircle owner cannot be removed' using errcode='22023'; end if;
 update public.whatsmedi_care_circle_memberships set left_at=now() where care_circle_id=p_circle and member_provider_id=p_member and left_at is null returning member_account_id into member_account;
 if member_account is null then raise exception 'Active membership required' using errcode='22023'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,case when p_voluntary then 'carecircle.membership.left' else 'carecircle.membership.revoked' end,jsonb_build_object('actorId',p_actor,'careCircleId',p_circle,'memberProviderId',p_member));
 return jsonb_build_object('careCircleId',p_circle,'memberProviderId',p_member,'status','left');
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_claim_provider_inbound(p_account uuid, p_contact uuid, p_conversation uuid, p_message text, p_phone_number_id text, p_sender_phone text, p_sender_user_id text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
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
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_crm_transaction(p_account uuid, p_actor uuid, p_kind text, p_body jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare contact uuid:=coalesce(p_body->>'contactId',p_body->>'contact_id')::uuid;
 person uuid:=(p_body->>'personId')::uuid; appointment uuid:=(p_body->>'appointmentId')::uuid;
 followup uuid:=(p_body->>'followUpId')::uuid; task uuid:=(p_body->>'crmActionId')::uuid;
 result jsonb; action_result jsonb; metadata jsonb:=coalesce(p_body->'metadata','{}')||jsonb_build_object('actorId',p_actor,'source','staff_recorded','externalConfirmation',false);
begin
 perform public.whatsmedi_require_permission(p_account,p_actor,'operations:write');
 if p_kind='outcomes' then perform public.whatsmedi_require_permission(p_account,p_actor,'clinical:write'); end if;
 if not exists(select 1 from public.contacts c where c.account_id=p_account and c.id=contact) then raise exception 'Contact outside account' using errcode='42501'; end if;
 if person is not null and not exists(select 1 from public.whatsmedi_wacrm_contact_mappings where account_id=p_account and wacrm_contact_id=contact and person_id=person) then raise exception 'Person/contact mismatch' using errcode='42501'; end if;
 if person is null then select person_id into person from public.whatsmedi_wacrm_contact_mappings where account_id=p_account and wacrm_contact_id=contact; end if;
 if appointment is not null and not exists(select 1 from public.whatsmedi_appointments where account_id=p_account and contact_id=contact and id=appointment and journey_id is null) then raise exception 'Appointment outside legacy context' using errcode='42501'; end if;
 if followup is not null and not exists(select 1 from public.whatsmedi_follow_ups where account_id=p_account and contact_id=contact and id=followup and journey_id is null) then raise exception 'Follow-up outside legacy context' using errcode='42501'; end if;
 if task is not null and not exists(select 1 from public.whatsmedi_crm_actions where account_id=p_account and contact_id=contact and id=task and journey_id is null) then raise exception 'Task outside legacy context' using errcode='42501'; end if;
 if p_body ? 'journeyId' then raise exception 'Use governed journey transitions' using errcode='22023'; end if;
 if person is not null then perform public.whatsmedi_require_consent(p_account,person,p_actor,case when p_kind='appointments' then 'appointment_booking' when p_kind='follow-ups' then 'follow_up' else 'care_coordination' end); end if;
 if p_kind='actions' then
  insert into public.whatsmedi_crm_actions(account_id,contact_id,action_type,title,due_at,metadata,owner_user_id)
   values(p_account,contact,p_body->>'action_type',p_body->>'title',(p_body->>'due_at')::timestamptz,metadata,p_actor) returning to_jsonb(whatsmedi_crm_actions.*) into result;
 elsif p_kind='appointments' then
  if p_body->>'providerId' is not null and not exists(select 1 from public.whatsmedi_providers where account_id=p_account and id=(p_body->>'providerId')::uuid and active) then raise exception 'Provider outside account' using errcode='42501'; end if;
  insert into public.whatsmedi_appointments(account_id,contact_id,person_id,provider_id,appointment_type,scheduled_at,notes,metadata)
   values(p_account,contact,person,(p_body->>'providerId')::uuid,p_body->>'appointmentType',(p_body->>'scheduledAt')::timestamptz,p_body->>'notes',metadata||jsonb_build_object('bookingState','pending')) returning to_jsonb(whatsmedi_appointments.*) into result;
 elsif p_kind='follow-ups' then
  insert into public.whatsmedi_follow_ups(account_id,contact_id,person_id,crm_action_id,appointment_id,follow_up_type,scheduled_at,notes,metadata,owner_user_id)
   values(p_account,contact,person,task,appointment,p_body->>'followUpType',(p_body->>'scheduledAt')::timestamptz,p_body->>'notes',metadata,p_actor) returning to_jsonb(whatsmedi_follow_ups.*) into result;
 elsif p_kind='outcomes' then
  insert into public.whatsmedi_outcomes(account_id,contact_id,person_id,appointment_id,follow_up_id,outcome_type,result,metadata)
   values(p_account,contact,person,appointment,followup,p_body->>'outcomeType',p_body->>'result',metadata) returning to_jsonb(whatsmedi_outcomes.*) into result;
  if task is not null then
   update public.whatsmedi_crm_actions set status='completed',completed_at=now(),updated_at=now(),metadata=whatsmedi_crm_actions.metadata||jsonb_build_object('outcomeId',result->>'id') where account_id=p_account and id=task returning to_jsonb(whatsmedi_crm_actions.*) into action_result;
  end if;
 else raise exception 'Unknown transaction' using errcode='22023'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,result->>'id','gate2.crm.'||p_kind,jsonb_build_object('actorId',p_actor,'resourceId',result->>'id','source','staff_recorded'));
 return jsonb_build_object('data',result,'crmAction',action_result);
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_gate4_context(p_account uuid, p_person uuid, p_contact uuid, p_provider uuid, p_service uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare service public.whatsmedi_services;
begin
 if auth.role() is distinct from 'service_role' then raise exception 'Trusted service boundary required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person and status='active' for share;
 if not found then raise exception 'Active subject membership required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_wacrm_contact_mappings m join public.whatsmedi_whatsapp_identities w on w.id=m.whatsapp_identity_id and w.account_id=m.account_id and w.person_id=m.person_id where m.account_id=p_account and m.person_id=p_person and m.wacrm_contact_id=p_contact and w.status='active' for share of m,w;
 if not found then raise exception 'Canonical identity required' using errcode='42501'; end if;
 perform 1 from public.whatsmedi_person_authorizations where account_id=p_account and person_id=p_person and actor_type='patient' and actor_id=p_person::text and relationship='self' and purpose='appointment_booking' and status='active' and granted_at<=now() and (expires_at is null or expires_at>now()) for share;
 if not found then raise exception 'Current appointment consent required' using errcode='42501'; end if;
 select s.* into service from public.whatsmedi_services s
 join public.whatsmedi_providers p on p.id=s.provider_id and p.account_id=s.account_id and p.active
 join public.whatsmedi_provider_clinics pc on pc.provider_id=p.id and pc.clinic_id=s.clinic_id and pc.account_id=s.account_id
 join public.whatsmedi_digital_clinics d on d.clinic_id=s.clinic_id and d.account_id=s.account_id
 where s.account_id=p_account and s.id=p_service and s.provider_id=p_provider and s.active and p.mobile_verified_at is not null and d.crm_status='active' and d.caredesk_status='active'
 for share of s,p,pc,d;
 if service.id is null then raise exception 'Eligible account provider/service required' using errcode='42501'; end if;
 return jsonb_build_object('accountId',p_account,'personId',p_person,'actorId',p_person,'consentPurpose','appointment_booking','providerId',p_provider,'serviceId',service.id,'serviceName',service.name,'providerBoundary','local_crm_request_pending_confirmation','journeys',(select coalesce(jsonb_agg(jsonb_build_object('id',id,'state',state) order by id),'[]'::jsonb) from public.whatsmedi_journeys where account_id=p_account and person_id=p_person));
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_gate4_history_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
begin
 if (tg_table_name='whatsmedi_action_executions' and to_jsonb(old)->'request'->'input'->>'workflow'='gate4' and to_jsonb(old)->>'status'='completed') or (tg_table_name='whatsmedi_health_events' and to_jsonb(old)->'metadata'->>'gate'='4') then raise exception 'Gate 4 terminal history is immutable' using errcode='55000'; end if;
 if tg_op='DELETE' then return old; end if; return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_journey_attribution()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.created_by is null then
    new.created_by := new.owner_user_id;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_journey_step_shape()
 RETURNS trigger
 LANGUAGE plpgsql
AS $function$
begin
  if new.step_type is null then new.step_type := new.state; end if;
  if new.assigned_user_id is null then new.assigned_user_id := new.owner_user_id; end if;
  if new.status is null then
    new.status := case when new.state = 'ACTION_FAILED' then 'failed' else 'completed' end;
  end if;
  if new.sequence is null then
    select coalesce(max(sequence), 0) + 1 into new.sequence
    from public.whatsmedi_journey_steps where journey_id = new.journey_id;
  end if;
  return new;
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_operate_transaction(p_account uuid, p_actor uuid, p_key text, p_operation text, p_payload jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare
 prior public.whatsmedi_operational_commands%rowtype; j public.whatsmedi_journeys%rowtype;
 contact public.contacts%rowtype; provider public.whatsmedi_providers%rowtype;
 service public.whatsmedi_services%rowtype; person uuid; conversation uuid; organisation uuid; clinic uuid;
 resource uuid; appointment uuid; followup uuid; task uuid; target text; v_phone text; verified_at timestamptz;
 result jsonb; evidence jsonb; subject uuid; owner_id uuid; from_state text; consent_id uuid;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,p_operation='provision');
 if p_key is null or length(p_key) not between 8 and 200 or jsonb_typeof(p_payload)<>'object' then
 raise exception 'Command key and object payload required' using errcode='22023'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_account::text||':'||p_key,0));
 select * into prior from public.whatsmedi_operational_commands where account_id=p_account and command_key=p_key;
 if found then
 if prior.actor_id<>p_actor or prior.operation<>p_operation or prior.payload<>p_payload then
 raise exception 'Idempotency key payload conflict' using errcode='23505'; end if;
 return prior.result;
 end if;
 evidence:=jsonb_build_object('actorId',p_actor,'commandKey',p_key,'source','staff_recorded','externalConfirmation',false);
 if p_operation='provision' then
  select u.phone,u.phone_confirmed_at into v_phone,verified_at from auth.users u where u.id=p_actor;
  if nullif(v_phone,'') is null or verified_at is null then raise exception 'Verified mobile required' using errcode='42501'; end if;
  if nullif(trim(p_payload->>'clinicName'),'') is null or nullif(trim(p_payload->>'organisationName'),'') is null or nullif(trim(p_payload->>'displayName'),'') is null then raise exception 'Provider, organisation and clinic names required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('provider:'||p_account::text,0));
  select * into provider from public.whatsmedi_providers where account_id=p_account and user_id=p_actor;
  if provider.id is not null then
   select clinic_id into clinic from public.whatsmedi_provider_clinics where provider_id=provider.id and role='owner';
   person:=provider.person_id;
  else
   v_phone:=regexp_replace(v_phone,'[^0-9]','','g');
   select * into contact from public.contacts where account_id=p_account and regexp_replace(contacts.phone,'[^0-9]','','g')=v_phone limit 1;
   if contact.id is null then
    insert into public.contacts(account_id,user_id,name,phone) values(p_account,p_actor,p_payload->>'displayName',v_phone) returning * into contact;
   end if;
   select r.person_id into person from public.resolve_whatsmedi_identity(p_account,contact.id,v_phone,null,p_payload->>'displayName','manual') r;
   insert into public.whatsmedi_person_accounts(account_id,person_id) values(p_account,person) on conflict do nothing;
   insert into public.whatsmedi_organisations(account_id,name) values(p_account,p_payload->>'organisationName') returning id into organisation;
   insert into public.whatsmedi_clinics(account_id,organisation_id,name) values(p_account,organisation,p_payload->>'clinicName') returning id into clinic;
   insert into public.whatsmedi_providers(account_id,person_id,user_id,verified_phone,mobile_verified_at)
    values(p_account,person,p_actor,v_phone,verified_at) returning * into provider;
   insert into public.whatsmedi_provider_clinics values(p_account,provider.id,clinic,'owner');
   insert into public.whatsmedi_digital_clinics(account_id,clinic_id,crm_status,caredesk_status) values(p_account,clinic,'active','active');
   insert into public.whatsmedi_trial_entitlements(account_id,product,ends_at) values(p_account,'digital_clinic',now()+interval '15 days');
  end if;
  result:=jsonb_build_object('providerId',provider.id,'personId',person,'clinicId',clinic,'accountId',p_account,'professionalVerification','not_verified');
 elsif p_operation='service' then
  perform public.whatsmedi_require_operator(p_account,p_actor,true);
  insert into public.whatsmedi_services(account_id,provider_id,clinic_id,name)
  values(p_account,(p_payload->>'providerId')::uuid,(p_payload->>'clinicId')::uuid,p_payload->>'name') returning id into resource;
  result:=jsonb_build_object('serviceId',resource);
 elsif p_operation='entry' then
  v_phone:=regexp_replace(coalesce(p_payload->>'phone',''),'[^0-9]','','g');
  if length(v_phone) not between 7 and 15 or nullif(trim(p_payload->>'name'),'') is null then raise exception 'Patient name and phone required' using errcode='22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('entry:'||p_account::text||':'||v_phone,0));
  select * into contact from public.contacts where account_id=p_account and regexp_replace(contacts.phone,'[^0-9]','','g')=v_phone limit 1;
  if contact.id is null then
   insert into public.contacts(account_id,user_id,name,phone) values(p_account,p_actor,p_payload->>'name',v_phone) returning * into contact;
  end if;
  select r.person_id into person from public.resolve_whatsmedi_identity(p_account,contact.id,v_phone,null,p_payload->>'name','manual') r;
  insert into public.whatsmedi_person_accounts(account_id,person_id) values(p_account,person) on conflict do nothing;
  select id into conversation from public.conversations where account_id=p_account and contact_id=contact.id limit 1;
  if conversation is null then
   insert into public.conversations(account_id,user_id,contact_id) values(p_account,p_actor,contact.id) returning id into conversation;
  end if;
  insert into public.whatsmedi_journeys(account_id,person_id,contact_id,conversation_id,owner_user_id)
  values(p_account,person,contact.id,conversation,p_actor) returning * into j;
  insert into public.whatsmedi_journey_steps(account_id,journey_id,state,owner_user_id,evidence) values(p_account,j.id,'CREATED',p_actor,evidence);
  result:=jsonb_build_object('journeyId',j.id,'personId',person,'contactId',contact.id,'conversationId',conversation,'state',j.state);
 elsif p_operation in ('consent','revoke') then
  person:=(p_payload->>'personId')::uuid;
  if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=person) then raise exception 'Person outside account' using errcode='42501'; end if;
  if nullif(trim(p_payload->>'evidenceReference'),'') is null or nullif(trim(p_payload->>'channel'),'') is null then raise exception 'Consent capture provenance required' using errcode='22023'; end if;
  if p_operation='consent' then
   insert into public.whatsmedi_person_authorizations(account_id,person_id,actor_type,actor_id,purpose,relationship,expires_at)
    values(p_account,person,'provider',p_actor::text,p_payload->>'purpose','recorded_patient_consent',(p_payload->>'expiresAt')::timestamptz)
   on conflict(account_id,person_id,actor_type,actor_id,purpose) do update set status='active',granted_at=now(),expires_at=excluded.expires_at returning id into consent_id;
  else
   update public.whatsmedi_person_authorizations set status='revoked' where account_id=p_account and person_id=person and actor_type='provider' and actor_id=p_actor::text and purpose=p_payload->>'purpose' returning id into consent_id;
   if consent_id is null then raise exception 'Consent grant not found' using errcode='22023'; end if;
  end if;
  insert into public.whatsmedi_consent_evidence(account_id,authorization_id,captured_by,channel,evidence_reference,operation)
   values(p_account,consent_id,p_actor,p_payload->>'channel',p_payload->>'evidenceReference',case when p_operation='consent' then 'grant' else 'revoke' end);
  result:=jsonb_build_object('authorizationId',consent_id,'status',case when p_operation='consent' then 'active' else 'revoked' end);
 elsif p_operation in ('transition','communicate','communication_claim','communication_result') then
  select * into j from public.whatsmedi_journeys where account_id=p_account and id=(p_payload->>'journeyId')::uuid for update;
  if j.id is null then raise exception 'Journey outside account' using errcode='42501'; end if;
  person:=j.person_id;
  perform public.whatsmedi_require_consent(p_account,person,p_actor,'care_coordination');
  if p_operation='transition' then
   target:=p_payload->>'state'; from_state:=j.state;
   if target is null or not ((j.state='CREATED' and target='INTAKE') or (j.state='INTAKE' and target='NEED_IDENTIFIED') or
    (j.state='NEED_IDENTIFIED' and target='SERVICE_SELECTED') or (j.state='SERVICE_SELECTED' and target='ACTION_PENDING') or
    (j.state='ACTION_PENDING' and target in ('ACTION_COMPLETED','ACTION_FAILED')) or
    (j.state in ('ACTION_COMPLETED','ACTION_FAILED') and target='FOLLOW_UP_DUE') or
    (j.state='FOLLOW_UP_DUE' and target='FOLLOW_UP_COMPLETED') or (j.state='FOLLOW_UP_COMPLETED' and target='OUTCOME_RECORDED') or
    (j.state='OUTCOME_RECORDED' and target='CLOSED')) then raise exception 'Invalid journey transition' using errcode='22023'; end if;
   if target='INTAKE' then
    owner_id:=coalesce((p_payload->>'ownerUserId')::uuid,p_actor);
    perform public.whatsmedi_require_operator(p_account,owner_id);
    update public.whatsmedi_journeys set owner_user_id=owner_id where id=j.id;
    insert into public.whatsmedi_crm_actions(account_id,contact_id,journey_id,owner_user_id,action_type,title,status)
     values(p_account,j.contact_id,j.id,owner_id,'care_request','Coordinate care request','in_progress');
   elsif target='NEED_IDENTIFIED' then
    insert into public.whatsmedi_needs(account_id,person_id,description,source,created_by)
     values(p_account,person,p_payload->>'description','staff_recorded',p_actor) returning id into resource;
    update public.whatsmedi_journeys set need_id=resource where id=j.id;
   elsif target='SERVICE_SELECTED' then
    select s.* into service from public.whatsmedi_services s join public.whatsmedi_providers p on p.id=s.provider_id
     join public.whatsmedi_digital_clinics d on d.clinic_id=s.clinic_id
     join public.whatsmedi_trial_entitlements e on e.account_id=s.account_id and e.product='digital_clinic'
     where s.account_id=p_account and s.id=(p_payload->>'serviceId')::uuid and s.active and p.active
     and d.crm_status='active' and d.caredesk_status='active' and e.status='active' and e.ends_at>now();
    if service.id is null then raise exception 'Operational service required' using errcode='22023'; end if;
    update public.whatsmedi_journeys set service_id=service.id where id=j.id;
   elsif target='ACTION_PENDING' then
    perform public.whatsmedi_require_consent(p_account,person,p_actor,'appointment_booking');
    select * into service from public.whatsmedi_services where id=j.service_id and account_id=p_account and active;
    if service.id is null then raise exception 'Active service required' using errcode='22023'; end if;
    insert into public.whatsmedi_appointments(account_id,contact_id,person_id,provider_id,journey_id,appointment_type,scheduled_at,metadata)
     values(p_account,j.contact_id,person,service.provider_id,j.id,service.name,(p_payload->>'scheduledAt')::timestamptz,evidence||jsonb_build_object('bookingState','pending','serviceId',service.id)) returning id into resource;
   elsif target in ('ACTION_COMPLETED','ACTION_FAILED') then
    if nullif(trim(p_payload->>'evidenceReference'),'') is null then raise exception 'Attributable action result required' using errcode='22023'; end if;
    update public.whatsmedi_appointments set status=case when target='ACTION_COMPLETED' then 'completed' else 'cancelled' end,
     metadata=metadata||evidence||jsonb_build_object('operationalResult',target,'evidenceReference',p_payload->>'evidenceReference'),updated_at=now() where account_id=p_account and journey_id=j.id;
   elsif target='FOLLOW_UP_DUE' then
    perform public.whatsmedi_require_consent(p_account,person,p_actor,'follow_up');
    select id into appointment from public.whatsmedi_appointments where account_id=p_account and journey_id=j.id;
    select id into task from public.whatsmedi_crm_actions where account_id=p_account and journey_id=j.id;
    insert into public.whatsmedi_follow_ups(account_id,contact_id,person_id,journey_id,owner_user_id,crm_action_id,appointment_id,follow_up_type,scheduled_at,metadata)
     values(p_account,j.contact_id,person,j.id,j.owner_user_id,task,appointment,'care_follow_up',(p_payload->>'scheduledAt')::timestamptz,evidence) returning id into resource;
   elsif target='FOLLOW_UP_COMPLETED' then
    perform public.whatsmedi_require_consent(p_account,person,p_actor,'follow_up');
    if nullif(trim(p_payload->>'evidenceReference'),'') is null then raise exception 'Follow-up completion evidence required' using errcode='22023'; end if;
    update public.whatsmedi_follow_ups set status='completed',completed_at=now(),updated_at=now(),metadata=metadata||evidence||jsonb_build_object('evidenceReference',p_payload->>'evidenceReference') where account_id=p_account and journey_id=j.id;
   elsif target='OUTCOME_RECORDED' then
    select id into appointment from public.whatsmedi_appointments where account_id=p_account and journey_id=j.id;
    select id into followup from public.whatsmedi_follow_ups where account_id=p_account and journey_id=j.id and status='completed';
    if followup is null then raise exception 'Completed follow-up required' using errcode='22023'; end if;
    insert into public.whatsmedi_outcomes(account_id,contact_id,person_id,journey_id,appointment_id,follow_up_id,outcome_type,result,metadata)
     values(p_account,j.contact_id,person,j.id,appointment,followup,'care_request',p_payload->>'result',evidence) returning id into resource;
    update public.whatsmedi_crm_actions set status='completed',completed_at=now(),updated_at=now() where account_id=p_account and journey_id=j.id;
   end if;
   update public.whatsmedi_journeys set state=target,updated_at=now() where id=j.id;
   insert into public.whatsmedi_journey_steps(account_id,journey_id,state,owner_user_id,evidence) values(p_account,j.id,target,p_actor,evidence||jsonb_build_object('fromState',from_state,'evidenceReference',p_payload->>'evidenceReference'));
   result:=jsonb_build_object('journeyId',j.id,'state',target,'resourceId',resource);
  elsif p_operation='communicate' then
   perform public.whatsmedi_require_consent(p_account,person,p_actor,p_payload->>'purpose');
   insert into public.whatsmedi_journey_communications(account_id,journey_id,conversation_id,content,purpose)
    values(p_account,j.id,j.conversation_id,p_payload->>'content',p_payload->>'purpose') returning id into resource;
   result:=jsonb_build_object('communicationId',resource,'status','queued');
  elsif p_operation='communication_claim' then
   perform public.whatsmedi_require_consent(p_account,person,p_actor,(select purpose from public.whatsmedi_journey_communications where account_id=p_account and journey_id=j.id and id=(p_payload->>'communicationId')::uuid));
   update public.whatsmedi_journey_communications set status='sending' where account_id=p_account and journey_id=j.id and id=(p_payload->>'communicationId')::uuid and status='queued' returning id into resource;
   if resource is null then raise exception 'Communication already claimed or unavailable' using errcode='23505'; end if;
   select to_jsonb(c) into result from public.whatsmedi_journey_communications c where id=resource;
  else
   target:=p_payload->>'status';
   if target not in ('sent','failed','uncertain') then raise exception 'Invalid communication result' using errcode='22023'; end if;
   if target='sent' and not exists(select 1 from public.messages m join public.conversations c on c.id=m.conversation_id where m.id=(p_payload->>'messageId')::uuid and c.account_id=p_account and c.id=j.conversation_id and m.sender_type='agent' and m.status in ('sent','delivered','read')) then raise exception 'Canonical sent message required' using errcode='22023'; end if;
   update public.whatsmedi_journey_communications set status=target,message_id=(p_payload->>'messageId')::uuid,error_code=p_payload->>'errorCode' where account_id=p_account and journey_id=j.id and id=(p_payload->>'communicationId')::uuid and status='sending' returning id into resource;
   if resource is null then raise exception 'Claimed communication required' using errcode='22023'; end if;
   result:=jsonb_build_object('communicationId',resource,'status',target);
  end if;
 else raise exception 'Unknown operation' using errcode='22023';
 end if;
 if person is not null then
  insert into public.whatsmedi_health_events(account_id,person_id,event_type,title,metadata,source,recorded_by,occurred_at)
   values(p_account,person,'gate2.'||p_operation,coalesce(target,p_operation),evidence||result||jsonb_build_object('journeyId',j.id),'system_recorded',p_actor,now());
 end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
  values(p_account,p_key,'gate2.'||p_operation,evidence||result||jsonb_build_object('personId',person,'journeyId',j.id,'authorization','current_account_role','result','committed'));
 insert into public.whatsmedi_operational_commands values(p_account,p_key,p_actor,p_operation,p_payload,result,now());
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_patient_360_projection(p_account uuid, p_actor uuid, p_person uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare result jsonb;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor);
 perform public.whatsmedi_require_consent(p_account,p_person,p_actor,'care_coordination');
 if not exists(select 1 from public.whatsmedi_person_accounts where account_id=p_account and person_id=p_person) then raise exception 'Person outside account' using errcode='42501'; end if;
 select jsonb_build_object('person',(select to_jsonb(p) from public.whatsmedi_persons p where id=p_person),
 'contacts',coalesce((select jsonb_agg(to_jsonb(c)) from public.contacts c join public.whatsmedi_wacrm_contact_mappings m on m.wacrm_contact_id=c.id and m.account_id=c.account_id where m.person_id=p_person and m.account_id=p_account),'[]'::jsonb),
 'journeys',coalesce((select jsonb_agg(to_jsonb(j) order by j.created_at) from public.whatsmedi_journeys j where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'needs',coalesce((select jsonb_agg(to_jsonb(n)) from public.whatsmedi_needs n where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'steps',coalesce((select jsonb_agg(to_jsonb(s) order by s.completed_at) from public.whatsmedi_journey_steps s join public.whatsmedi_journeys j on j.id=s.journey_id where j.account_id=p_account and j.person_id=p_person),'[]'::jsonb),
 'tasks',coalesce((select jsonb_agg(to_jsonb(t)) from public.whatsmedi_crm_actions t join public.whatsmedi_journeys j on j.id=t.journey_id where j.account_id=p_account and j.person_id=p_person),'[]'::jsonb),
 'appointments',coalesce((select jsonb_agg(to_jsonb(a)) from public.whatsmedi_appointments a where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'followUps',coalesce((select jsonb_agg(to_jsonb(f)) from public.whatsmedi_follow_ups f where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'outcomes',coalesce((select jsonb_agg(to_jsonb(o)) from public.whatsmedi_outcomes o where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'communications',coalesce((select jsonb_agg(to_jsonb(c)) from public.whatsmedi_journey_communications c join public.whatsmedi_journeys j on j.id=c.journey_id where j.account_id=p_account and j.person_id=p_person),'[]'::jsonb),
 'timeline',coalesce((select jsonb_agg(to_jsonb(e) order by e.occurred_at,e.id) from public.whatsmedi_health_events e where account_id=p_account and person_id=p_person),'[]'::jsonb),
 'audit',coalesce((select jsonb_agg(to_jsonb(a) order by a.created_at,a.id) from public.whatsmedi_ai_audit a where account_id=p_account and metadata->>'personId'=p_person::text),'[]'::jsonb)) into result;
 return result;
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_permissions(p_account uuid, p_actor uuid)
 RETURNS text[]
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
 select r.permissions from public.profiles p
 left join public.whatsmedi_staff_roles s on s.account_id=p.account_id and s.user_id=p.user_id
 join public.whatsmedi_operational_roles r on r.code=case when p.account_role::text in ('owner','admin') then p.account_role::text when p.account_role::text='agent' then coalesce(s.role,'front_desk') else null end
 where p.account_id=p_account and p.user_id=p_actor;
$function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_provider_activation(p_account uuid, p_actor uuid, p_provider uuid, p_type text, p_credentials jsonb, p_paused boolean DEFAULT NULL::boolean)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare path text; state text; credential jsonb;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_providers where id=p_provider and account_id=p_account and user_id=p_actor) then raise exception 'Owned provider required' using errcode='42501'; end if;
 if p_paused is null and not exists(select 1 from public.whatsmedi_organisations where account_id=p_account and provider_type=p_type) then raise exception 'Provider type mismatch' using errcode='42501'; end if;
 path:='/provider/'||p_provider::text;
 if p_paused is not null then
  update public.whatsmedi_provider_activation_profiles set lifecycle_state=case when p_paused then 'paused' else 'pending_review' end,updated_at=now() where account_id=p_account and provider_id=p_provider returning lifecycle_state into state;
  if state is null then raise exception 'Activation profile required' using errcode='22023'; end if;
 else
  insert into public.whatsmedi_provider_activation_profiles(account_id,provider_id,provider_type,private_presence_path,lifecycle_state)
  values(p_account,p_provider,p_type,path,'pending_review')
  on conflict(provider_id) do update set updated_at=now() returning lifecycle_state into state;
  for credential in select value from jsonb_array_elements(p_credentials) loop
   insert into public.whatsmedi_provider_credentials(account_id,provider_id,credential_type,private_reference)
   values(p_account,p_provider,credential->>'type',credential->>'reference')
   on conflict(provider_id,credential_type) do update set private_reference=excluded.private_reference,status='pending_review',submitted_at=now(),verified_at=null,verified_by=null;
  end loop;
 end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata)
 values(p_account,gen_random_uuid()::text,case when p_paused=true then 'provider.activation.paused' when p_paused=false then 'provider.activation.resumed' else 'provider.activation.created' end,jsonb_build_object('actorId',p_actor,'providerId',p_provider,'providerType',p_type,'privatePresence',path,'lifecycleState',state,'publicListingEnabled',false,'regulatedServicesEnabled',false));
 return jsonb_build_object('providerId',p_provider,'privatePresencePath',path,'lifecycleState',state,'publicListingEnabled',false,'regulatedServicesEnabled',false);
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_provider_credential_register(p_account uuid, p_actor uuid, p_provider uuid, p_type text, p_key text, p_mime text, p_bytes integer, p_sha256 text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare doc uuid; previous public.whatsmedi_provider_credential_documents%rowtype;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,true);
 if not exists(select 1 from public.whatsmedi_providers where id=p_provider and account_id=p_account and user_id=p_actor) then raise exception 'Owned provider required' using errcode='42501'; end if;
 if p_key !~ ('^provider-credentials/'||p_account::text||'/'||p_provider::text||'/[a-f0-9-]+$') then raise exception 'Private provider-bound storage key required' using errcode='22023'; end if;
 select * into previous from public.whatsmedi_provider_credential_documents
   where account_id=p_account and provider_id=p_provider and credential_type=p_type
     and status in ('pending_review','correction_requested') for update;
 if previous.id is not null and previous.status='pending_review' then raise exception 'Credential already pending review' using errcode='23505'; end if;
 if previous.id is not null then
   update public.whatsmedi_provider_credential_documents set status='superseded' where id=previous.id;
 end if;
 insert into public.whatsmedi_provider_credential_documents(account_id,provider_id,credential_type,storage_key,mime,bytes,sha256,submitted_by)
 values(p_account,p_provider,p_type,p_key,p_mime,p_bytes,p_sha256,p_actor) returning id into doc;
 update public.whatsmedi_provider_credentials set review_status='pending_review'
   where account_id=p_account and provider_id=p_provider and credential_type=p_type;
 update public.whatsmedi_provider_activation_profiles set verification_status='pending_review',verification_decided_by=null,verification_decided_at=null,verification_reason=null,updated_at=now()
   where account_id=p_account and provider_id=p_provider and verification_status <> 'suspended';
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values
   (p_account,gen_random_uuid()::text,case when previous.id is null then 'provider.credential.uploaded' else 'provider.credential.resubmitted' end,
    jsonb_build_object('actorId',p_actor,'documentId',doc,'providerId',p_provider,'credentialType',p_type,'supersedesDocumentId',previous.id));
 return jsonb_build_object('documentId',doc,'storageKey',p_key,'status','pending_review','supersedesDocumentId',previous.id);
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_provider_credential_review(p_account uuid, p_actor uuid, p_document uuid, p_decision text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare doc public.whatsmedi_provider_credential_documents%rowtype; owner_id uuid; next_status text;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,false);
 if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin')) then raise exception 'Qualified reviewer required' using errcode='42501'; end if;
 select * into doc from public.whatsmedi_provider_credential_documents where id=p_document and account_id=p_account for update;
 if doc.id is null then raise exception 'Credential document outside account' using errcode='42501'; end if;
 if doc.status <> 'pending_review' then raise exception 'Pending credential document required' using errcode='22023'; end if;
 select user_id into owner_id from public.whatsmedi_providers where id=doc.provider_id and account_id=p_account;
 if owner_id=p_actor then raise exception 'Provider self-approval denied' using errcode='42501'; end if;
 if p_decision not in ('approve','reject','request_correction') or nullif(trim(p_reason),'') is null then raise exception 'Decision and reason required' using errcode='22023'; end if;
 next_status:=case p_decision when 'approve' then 'approved' when 'reject' then 'rejected' else 'correction_requested' end;
 update public.whatsmedi_provider_credential_documents set status=next_status,reviewed_by=p_actor,reviewed_at=now(),reviewer_reason=p_reason where id=doc.id;
 update public.whatsmedi_provider_credentials set review_status=next_status where account_id=p_account and provider_id=doc.provider_id and credential_type=doc.credential_type;
 update public.whatsmedi_provider_activation_profiles set verification_status='pending_review',verification_decided_by=null,verification_decided_at=null,verification_reason=null,updated_at=now()
   where account_id=p_account and provider_id=doc.provider_id and verification_status <> 'suspended';
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.credential.reviewed',jsonb_build_object('actorId',p_actor,'documentId',doc.id,'providerId',doc.provider_id,'decision',p_decision,'reason',p_reason));
 return jsonb_build_object('documentId',doc.id,'status',next_status,'reviewerId',p_actor);
end $function$
;
CREATE OR REPLACE FUNCTION public.whatsmedi_provider_verification_decide(p_account uuid, p_actor uuid, p_provider uuid, p_required_credentials jsonb, p_decision text, p_reason text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'pg_catalog', 'pg_temp'
AS $function$
declare owner_id uuid; missing text[]; next_status text;
begin
 perform public.whatsmedi_require_operator(p_account,p_actor,false);
 if not exists(select 1 from public.profiles where account_id=p_account and user_id=p_actor and account_role::text in ('owner','admin')) then raise exception 'Qualified reviewer required' using errcode='42501'; end if;
 select user_id into owner_id from public.whatsmedi_providers where id=p_provider and account_id=p_account;
 if owner_id is null then raise exception 'Provider outside account' using errcode='42501'; end if;
 if owner_id=p_actor then raise exception 'Provider self-verification denied' using errcode='42501'; end if;
 if p_decision not in ('verify','suspend') or nullif(trim(p_reason),'') is null then raise exception 'Verification decision and reason required' using errcode='22023'; end if;
 if p_decision='verify' then
   if jsonb_typeof(p_required_credentials) <> 'array' or jsonb_array_length(p_required_credentials)=0 then raise exception 'Required credentials contract unavailable' using errcode='22023'; end if;
   if exists(select 1 from public.whatsmedi_provider_activation_profiles where account_id=p_account and provider_id=p_provider and lifecycle_state='paused') then raise exception 'Paused provider cannot be verified' using errcode='42501'; end if;
   select array_agg(required.credential_type) into missing from jsonb_array_elements_text(p_required_credentials) required(credential_type)
     where not exists(select 1 from public.whatsmedi_provider_credential_documents doc where doc.account_id=p_account and doc.provider_id=p_provider and doc.credential_type=required.credential_type and doc.status='approved');
   if missing is not null then raise exception 'All required credentials must be independently approved' using errcode='42501'; end if;
   next_status:='verified';
 else next_status:='suspended'; end if;
 update public.whatsmedi_provider_activation_profiles set verification_status=next_status,verification_decided_by=p_actor,verification_decided_at=now(),verification_reason=p_reason,updated_at=now()
   where account_id=p_account and provider_id=p_provider;
 if not found then raise exception 'Activation profile required' using errcode='22023'; end if;
 insert into public.whatsmedi_ai_audit(account_id,correlation_id,action,metadata) values(p_account,gen_random_uuid()::text,'provider.verification.'||next_status,jsonb_build_object('actorId',p_actor,'providerId',p_provider,'reason',p_reason));
 return jsonb_build_object('providerId',p_provider,'verificationStatus',next_status,'publicListingEnabled',false,'regulatedServicesEnabled',false);
end $function$
;
CREATE TRIGGER whatsmedi_gate4_execution_history BEFORE DELETE OR UPDATE ON whatsmedi_action_executions FOR EACH ROW EXECUTE FUNCTION whatsmedi_gate4_history_guard();
CREATE TRIGGER whatsmedi_gate4_event_history BEFORE DELETE OR UPDATE ON whatsmedi_health_events FOR EACH ROW EXECUTE FUNCTION whatsmedi_gate4_history_guard();
CREATE TRIGGER whatsmedi_value_attribution AFTER INSERT ON whatsmedi_health_events FOR EACH ROW EXECUTE FUNCTION whatsmedi_attribute_event();
CREATE TRIGGER whatsmedi_journey_steps_shape BEFORE INSERT ON whatsmedi_journey_steps FOR EACH ROW EXECUTE FUNCTION whatsmedi_journey_step_shape();
CREATE TRIGGER whatsmedi_journeys_attribution BEFORE INSERT ON whatsmedi_journeys FOR EACH ROW EXECUTE FUNCTION whatsmedi_journey_attribution();
commit;
