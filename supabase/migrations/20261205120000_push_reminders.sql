-- Rappels push (série du soir, pesée du matin).
-- • Chaque client gère ses propres abonnements (un par téléphone) et ses horaires.
-- • L'envoi est fait par le Worker Cloudflare (tâche planifiée, toutes les 15 min)
--   avec la clé service_role : lui seul peut appeler push_claim_due().
-- • Aucun rappel n'est envoyé si le client a déjà coché un aliment aujourd'hui.

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null unique check (endpoint like 'https://%'),
  p256dh text not null,
  auth text not null,
  timezone text not null default 'America/Toronto',
  evening_enabled boolean not null default true,
  evening_time time not null default '19:30',
  morning_enabled boolean not null default true,
  morning_time time not null default '07:30',
  weigh_days smallint[] not null default '{1,3,6}',   -- 0 = dimanche … 6 = samedi
  streak_snapshot integer not null default 0 check (streak_snapshot >= 0),
  streak_snapshot_date date,
  last_evening_date date,
  last_morning_date date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id);

alter table public.push_subscriptions enable row level security;
revoke all on public.push_subscriptions from public, anon, authenticated;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

drop policy if exists push_subscriptions_own on public.push_subscriptions;
create policy push_subscriptions_own on public.push_subscriptions
  for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

-- Le fuseau doit être un fuseau connu de Postgres (sinon on garde celui de Montréal).
create or replace function private.push_safe_timezone(p_timezone text)
returns text
language sql
stable
as $$
  select case when exists (select 1 from pg_timezone_names where name = p_timezone) then p_timezone else 'America/Toronto' end;
$$;

-- Réservé au Worker : renvoie les rappels à envoyer maintenant et les marque comme envoyés
-- (une seule fois par jour et par type, même si la tâche tourne plusieurs fois).
create or replace function public.push_claim_due(p_now timestamptz default now())
returns table (
  id uuid,
  endpoint text,
  p256dh text,
  auth text,
  kind text,
  streak integer
)
language plpgsql
security definer
set search_path = public, private, pg_temp
as $$
#variable_conflict use_column
begin
  return query
  with local as (
    select s.*,
           (p_now at time zone private.push_safe_timezone(s.timezone)) as local_ts
    from public.push_subscriptions s
  ),
  evening as (
    select l.id, 'evening'::text as kind, l.local_ts::date as local_date,
           case when l.streak_snapshot_date >= l.local_ts::date - 1 then l.streak_snapshot else 0 end as streak
    from local l
    where l.evening_enabled
      and l.local_ts::time >= l.evening_time
      and l.local_ts::time < least(l.evening_time + interval '2 hours', time '23:30')
      and (l.last_evening_date is null or l.last_evening_date < l.local_ts::date)
      and not exists (
        select 1 from public.user_daily_state d
        where d.user_id = l.user_id
          and d.date_key::text = to_char(l.local_ts::date, 'YYYY-MM-DD')
          and d.status_json::text like '%"done"%'
      )
  ),
  morning as (
    select l.id, 'morning'::text as kind, l.local_ts::date as local_date, 0 as streak
    from local l
    where l.morning_enabled
      and extract(dow from l.local_ts)::smallint = any (l.weigh_days)
      and l.local_ts::time >= l.morning_time
      and l.local_ts::time < l.morning_time + interval '2 hours'
      and (l.last_morning_date is null or l.last_morning_date < l.local_ts::date)
  ),
  due as (
    select * from evening
    union all
    select * from morning
  ),
  marked as (
    update public.push_subscriptions s
       set last_evening_date = case when due.kind = 'evening' then due.local_date else s.last_evening_date end,
           last_morning_date = case when due.kind = 'morning' then due.local_date else s.last_morning_date end
      from due
     where s.id = due.id
    returning s.id, due.kind, due.streak
  )
  select s.id, s.endpoint, s.p256dh, s.auth, m.kind, m.streak
  from marked m
  join public.push_subscriptions s on s.id = m.id;
end;
$$;

-- Réservé au Worker : supprime un abonnement que le navigateur a révoqué (404 / 410).
create or replace function public.push_remove_endpoint(p_endpoint text)
returns void
language sql
security definer
set search_path = public, pg_temp
as $$
  delete from public.push_subscriptions where endpoint = p_endpoint;
$$;

revoke all on function public.push_claim_due(timestamptz) from public, anon, authenticated;
revoke all on function public.push_remove_endpoint(text) from public, anon, authenticated;
revoke all on function private.push_safe_timezone(text) from public, anon, authenticated;
grant execute on function public.push_claim_due(timestamptz) to service_role;
grant execute on function public.push_remove_endpoint(text) to service_role;
grant execute on function private.push_safe_timezone(text) to service_role;
