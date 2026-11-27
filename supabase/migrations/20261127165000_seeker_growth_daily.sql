create table public.seeker_growth_daily (
  account_id uuid not null references public.accounts(id) on delete cascade,
  reporting_day date not null,
  verified_activations integer not null check (verified_activations between 0 and 10000000),
  updated_at timestamptz not null default now(),
  primary key (account_id, reporting_day)
);

alter table public.seeker_growth_daily enable row level security;
revoke all on table public.seeker_growth_daily from public, anon, authenticated;
grant select, insert, update on table public.seeker_growth_daily to authenticated;

create policy seeker_growth_daily_read on public.seeker_growth_daily
for select to authenticated using (
  exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.account_id = seeker_growth_daily.account_id
      and p.account_role in ('owner', 'admin')
  )
);

create policy seeker_growth_daily_insert on public.seeker_growth_daily
for insert to authenticated with check (
  reporting_day <= (now() at time zone 'Asia/Kolkata')::date
  and exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.account_id = seeker_growth_daily.account_id
      and p.account_role in ('owner', 'admin')
  )
);

create policy seeker_growth_daily_update on public.seeker_growth_daily
for update to authenticated using (
  exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.account_id = seeker_growth_daily.account_id
      and p.account_role in ('owner', 'admin')
  )
) with check (
  reporting_day <= (now() at time zone 'Asia/Kolkata')::date
  and exists (
    select 1 from public.profiles p
    where p.user_id = (select auth.uid())
      and p.account_id = seeker_growth_daily.account_id
      and p.account_role in ('owner', 'admin')
  )
);

create function public.seeker_growth_snapshot(target_account_id uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'total', (
      select sum(d.verified_activations)
      from public.seeker_growth_daily d where d.account_id = target_account_id
    ),
    'recent', coalesce((
      select jsonb_agg(to_jsonb(r) order by r.reporting_day desc)
      from (
        select reporting_day, verified_activations
        from public.seeker_growth_daily
        where account_id = target_account_id
        order by reporting_day desc limit 30
      ) r
    ), '[]'::jsonb)
  );
$$;

revoke all on function public.seeker_growth_snapshot(uuid) from public, anon;
grant execute on function public.seeker_growth_snapshot(uuid) to authenticated;
