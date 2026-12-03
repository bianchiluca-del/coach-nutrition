-- Crédits IA au prix coûtant.
-- • L'utilisateur peut LIRE son solde et son historique, jamais les modifier.
-- • Toute écriture passe par des fonctions réservées au rôle service_role
--   (appelées uniquement par le Worker Cloudflare, avec sa clé secrète).
-- • Enveloppe gratuite globale : tant que le coût réel des analyses offertes
--   reste sous le plafond (5 $ par défaut), personne n'est débité.

-- ---------- Tables ----------

create table if not exists public.ai_credit_balances (
  user_id uuid primary key references auth.users(id) on delete cascade,
  balance integer not null default 0 check (balance >= 0),
  updated_at timestamptz not null default now()
);

create table if not exists public.ai_credit_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  delta integer not null,
  kind text not null check (kind in ('purchase', 'debit', 'refund', 'grant', 'adjustment')),
  task_type text,
  request_id uuid,
  stripe_session_id text unique,
  stripe_event_id text,
  amount_cents integer,
  currency text,
  balance_after integer not null,
  created_at timestamptz not null default now()
);

create index if not exists ai_credit_ledger_user_created_idx
  on public.ai_credit_ledger(user_id, created_at desc);

create table if not exists private.ai_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete set null,
  task_type text not null check (task_type in ('daily_analysis', 'meal_replacement', 'strategic_adjustment')),
  billing text not null check (billing in ('free_pool', 'credits', 'unlimited')),
  credits_charged integer not null default 0 check (credits_charged >= 0),
  status text not null default 'pending' check (status in ('pending', 'succeeded', 'failed')),
  cost_usd numeric(12, 6) not null default 0 check (cost_usd >= 0),
  created_at timestamptz not null default now(),
  finished_at timestamptz
);

create index if not exists ai_requests_created_idx on private.ai_requests(created_at);
create index if not exists ai_requests_pending_idx on private.ai_requests(status, created_at) where status = 'pending';
create index if not exists ai_requests_billing_idx on private.ai_requests(billing);

create table if not exists private.stripe_events (
  event_id text primary key,
  received_at timestamptz not null default now()
);

-- ---------- Droits ----------

alter table public.ai_credit_balances enable row level security;
alter table public.ai_credit_ledger enable row level security;
alter table private.ai_requests enable row level security;
alter table private.stripe_events enable row level security;

revoke all on public.ai_credit_balances from public, anon, authenticated;
revoke all on public.ai_credit_ledger from public, anon, authenticated;
revoke all on private.ai_requests from public, anon, authenticated;
revoke all on private.stripe_events from public, anon, authenticated;

grant select on public.ai_credit_balances to authenticated;
grant select on public.ai_credit_ledger to authenticated;

drop policy if exists "Lecture de son propre solde" on public.ai_credit_balances;
create policy "Lecture de son propre solde" on public.ai_credit_balances
  for select to authenticated using (user_id = (select auth.uid()));

drop policy if exists "Lecture de son propre historique" on public.ai_credit_ledger;
create policy "Lecture de son propre historique" on public.ai_credit_ledger
  for select to authenticated using (user_id = (select auth.uid()));

-- ---------- Fonctions internes ----------

create or replace function private.ai_finish(p_request_id uuid, p_success boolean, p_cost_usd numeric)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request private.ai_requests%rowtype;
  v_balance integer;
begin
  update private.ai_requests
     set status = case when p_success then 'succeeded' else 'failed' end,
         cost_usd = greatest(0, coalesce(p_cost_usd, 0)),
         finished_at = now()
   where id = p_request_id and status = 'pending'
  returning * into v_request;

  -- Déjà clôturée : on ne rembourse jamais deux fois.
  if not found then
    return jsonb_build_object('ok', false, 'code', 'already_finished');
  end if;

  if not p_success and v_request.credits_charged > 0 then
    update public.ai_credit_balances
       set balance = balance + v_request.credits_charged, updated_at = now()
     where user_id = v_request.user_id
    returning balance into v_balance;
    insert into public.ai_credit_ledger (user_id, delta, kind, task_type, request_id, balance_after)
    values (v_request.user_id, v_request.credits_charged, 'refund', v_request.task_type, v_request.id, v_balance);
  end if;

  return jsonb_build_object(
    'ok', true,
    'refunded', (not p_success and v_request.credits_charged > 0),
    'balance', v_balance
  );
end;
$$;

revoke all on function private.ai_finish(uuid, boolean, numeric) from public, anon, authenticated;

-- ---------- Fonctions appelées par le Worker (service_role uniquement) ----------

-- Réserve (débite) AVANT l'appel OpenAI. Atomique : un verrou sérialise les
-- débuts de requête, donc le quota global et le solde ne peuvent pas être dépassés.
create or replace function public.ai_begin_request(
  p_user_id uuid,
  p_task_type text,
  p_credits integer,
  p_unlimited boolean,
  p_global_daily_limit integer,
  p_free_pool_usd numeric,
  p_time_zone text default 'Europe/Zurich',
  p_signup_credits integer default 0
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_day_start timestamptz;
  v_today integer;
  v_unlimited boolean;
  v_pool_spent numeric;
  v_balance integer;
  v_billing text;
  v_charge integer := 0;
  v_request_id uuid;
  v_stale uuid;
begin
  if p_user_id is null or p_credits is null or p_credits < 0 or p_credits > 100 then
    raise exception 'Paramètres invalides' using errcode = '22023';
  end if;

  perform pg_advisory_xact_lock(hashtext('ai_begin_request'));

  -- Requêtes restées « en cours » plus de 15 minutes (Worker interrompu) :
  -- clôturées en échec et remboursées automatiquement.
  for v_stale in
    select id from private.ai_requests
     where status = 'pending' and created_at < now() - interval '15 minutes'
  loop
    perform private.ai_finish(v_stale, false, 0);
  end loop;

  v_day_start := date_trunc('day', now() at time zone p_time_zone) at time zone p_time_zone;
  select count(*) into v_today from private.ai_requests where created_at >= v_day_start;
  if v_today >= greatest(0, coalesce(p_global_daily_limit, 50)) then
    return jsonb_build_object('ok', false, 'code', 'global_quota_reached');
  end if;

  v_unlimited := coalesce(p_unlimited, false) or exists (
    select 1 from private.user_roles where user_id = p_user_id and role = 'coach'
  );
  select coalesce(sum(cost_usd), 0) into v_pool_spent
    from private.ai_requests where billing = 'free_pool';

  if v_unlimited then
    v_billing := 'unlimited';
  elsif v_pool_spent < greatest(0, coalesce(p_free_pool_usd, 0)) then
    v_billing := 'free_pool';
  else
    v_billing := 'credits';
    v_charge := p_credits;
    -- Premier passage : création du solde (crédits de bienvenue, 0 par défaut).
    insert into public.ai_credit_balances (user_id, balance)
    values (p_user_id, greatest(0, coalesce(p_signup_credits, 0)))
    on conflict (user_id) do nothing;
    if found and coalesce(p_signup_credits, 0) > 0 then
      insert into public.ai_credit_ledger (user_id, delta, kind, balance_after)
      values (p_user_id, p_signup_credits, 'grant', p_signup_credits);
    end if;
    select balance into v_balance from public.ai_credit_balances where user_id = p_user_id for update;
    if v_balance < v_charge then
      return jsonb_build_object('ok', false, 'code', 'no_credits', 'balance', v_balance, 'required', v_charge);
    end if;
  end if;

  insert into private.ai_requests (user_id, task_type, billing, credits_charged)
  values (p_user_id, p_task_type, v_billing, v_charge)
  returning id into v_request_id;

  if v_charge > 0 then
    update public.ai_credit_balances
       set balance = balance - v_charge, updated_at = now()
     where user_id = p_user_id
    returning balance into v_balance;
    insert into public.ai_credit_ledger (user_id, delta, kind, task_type, request_id, balance_after)
    values (p_user_id, -v_charge, 'debit', p_task_type, v_request_id, v_balance);
  end if;

  return jsonb_build_object(
    'ok', true, 'request_id', v_request_id, 'billing', v_billing,
    'charged', v_charge, 'balance', v_balance
  );
end;
$$;

-- Clôture la requête : enregistre le coût réel ; en cas d'échec, rembourse.
create or replace function public.ai_finish_request(p_request_id uuid, p_success boolean, p_cost_usd numeric)
returns jsonb
language sql
security definer
set search_path = ''
as $$
  select private.ai_finish(p_request_id, p_success, p_cost_usd);
$$;

-- Crédite un achat Stripe. Idempotent : un même événement ou une même session
-- de paiement ne crédite qu'une seule fois.
create or replace function public.credits_apply_purchase(
  p_event_id text,
  p_session_id text,
  p_user_id uuid,
  p_credits integer,
  p_amount_cents integer,
  p_currency text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_balance integer;
begin
  if p_event_id is null or p_session_id is null or p_user_id is null
     or p_credits is null or p_credits <= 0 or p_credits > 100000 then
    raise exception 'Achat invalide' using errcode = '22023';
  end if;

  insert into private.stripe_events (event_id) values (p_event_id) on conflict (event_id) do nothing;
  if not found then
    return jsonb_build_object('applied', false, 'reason', 'duplicate_event');
  end if;

  if exists (select 1 from public.ai_credit_ledger where stripe_session_id = p_session_id) then
    return jsonb_build_object('applied', false, 'reason', 'duplicate_session');
  end if;

  insert into public.ai_credit_balances (user_id, balance) values (p_user_id, p_credits)
  on conflict (user_id) do update
    set balance = public.ai_credit_balances.balance + excluded.balance, updated_at = now()
  returning balance into v_balance;

  insert into public.ai_credit_ledger
    (user_id, delta, kind, stripe_session_id, stripe_event_id, amount_cents, currency, balance_after)
  values
    (p_user_id, p_credits, 'purchase', p_session_id, p_event_id, p_amount_cents, p_currency, v_balance);

  return jsonb_build_object('applied', true, 'balance', v_balance);
end;
$$;

-- État affiché dans l'app : solde, enveloppe gratuite restante, compte illimité.
create or replace function public.ai_credit_status(p_user_id uuid, p_unlimited boolean, p_free_pool_usd numeric)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'balance', coalesce((select balance from public.ai_credit_balances where user_id = p_user_id), 0),
    'unlimited', coalesce(p_unlimited, false) or exists (
      select 1 from private.user_roles where user_id = p_user_id and role = 'coach'
    ),
    'free_pool_spent_usd', (select coalesce(sum(cost_usd), 0) from private.ai_requests where billing = 'free_pool'),
    'free_pool_usd', greatest(0, coalesce(p_free_pool_usd, 0))
  );
$$;

revoke all on function public.ai_begin_request(uuid, text, integer, boolean, integer, numeric, text, integer) from public, anon, authenticated;
revoke all on function public.ai_finish_request(uuid, boolean, numeric) from public, anon, authenticated;
revoke all on function public.credits_apply_purchase(text, text, uuid, integer, integer, text) from public, anon, authenticated;
revoke all on function public.ai_credit_status(uuid, boolean, numeric) from public, anon, authenticated;

grant execute on function public.ai_begin_request(uuid, text, integer, boolean, integer, numeric, text, integer) to service_role;
grant execute on function public.ai_finish_request(uuid, boolean, numeric) to service_role;
grant execute on function public.credits_apply_purchase(text, text, uuid, integer, integer, text) to service_role;
grant execute on function public.ai_credit_status(uuid, boolean, numeric) to service_role;
