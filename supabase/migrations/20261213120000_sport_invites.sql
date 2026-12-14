-- Coach Sport : invitations et accès séparés de Coach Nutrition.
-- Un code Sport (CS-…) donne accès à Coach Sport seulement, avec ses propres places.
-- Le compte (courriel + mot de passe) reste le même pour les deux applis.

create table if not exists private.sport_invites (
  id uuid primary key default gen_random_uuid(),
  code_hash text not null unique,
  label text not null check (char_length(label) between 1 and 80),
  created_by uuid references auth.users(id) on delete set null,
  used_by uuid unique references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '90 days'),
  used_at timestamptz,
  revoked_at timestamptz
);

create table if not exists private.sport_assignments (
  id uuid primary key default gen_random_uuid(),
  coach_id uuid not null references auth.users(id) on delete cascade,
  client_id uuid not null references auth.users(id) on delete cascade,
  invite_id uuid unique references private.sport_invites(id) on delete set null,
  status text not null default 'active' check (status in ('active', 'ended')),
  created_at timestamptz not null default now(),
  unique (coach_id, client_id)
);

alter table private.sport_invites enable row level security;
alter table private.sport_assignments enable row level security;
revoke all on private.sport_invites from public, anon, authenticated;
revoke all on private.sport_assignments from public, anon, authenticated;

-- Les personnes qui utilisaient déjà Coach Sport gardent leur accès.
create table if not exists private.sport_legacy_access (
  user_id uuid primary key references auth.users(id) on delete cascade
);
alter table private.sport_legacy_access enable row level security;
revoke all on private.sport_legacy_access from public, anon, authenticated;
insert into private.sport_legacy_access (user_id)
select user_id from private.sport_state
on conflict do nothing;

create or replace function private.has_sport_access(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from private.user_roles where user_id = p_user_id and role = 'coach')
    or exists (select 1 from private.sport_invites where used_by = p_user_id and revoked_at is null)
    or exists (select 1 from private.sport_legacy_access where user_id = p_user_id);
$$;
revoke all on function private.has_sport_access(uuid) from public, anon, authenticated;

create or replace function public.get_sport_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'has_access', private.has_sport_access((select auth.uid())),
    'is_coach', private.current_user_is_coach()
  );
$$;

create or replace function public.check_sport_invite(p_code text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from private.sport_invites
    where code_hash = private.normalized_invite_hash(p_code)
      and used_by is null
      and revoked_at is null
      and expires_at > now()
  );
$$;

create or replace function public.redeem_sport_invite(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  current_user_id uuid := (select auth.uid());
  claimed private.sport_invites%rowtype;
begin
  if current_user_id is null then
    raise exception 'Une session authentifiée est requise.' using errcode = '28000';
  end if;

  update private.sport_invites
  set used_by = current_user_id,
      used_at = coalesce(used_at, now())
  where code_hash = private.normalized_invite_hash(p_code)
    and (used_by is null or used_by = current_user_id)
    and revoked_at is null
    and expires_at > now()
  returning * into claimed;

  if claimed.id is null then
    if private.has_sport_access(current_user_id) then
      return jsonb_build_object('has_access', true);
    end if;
    raise exception 'Ce code d’invitation est invalide, expiré ou déjà utilisé.' using errcode = 'P0001';
  end if;

  if claimed.created_by is not null
     and claimed.created_by <> current_user_id
     and exists (select 1 from private.user_roles where user_id = claimed.created_by and role = 'coach') then
    insert into private.sport_assignments (coach_id, client_id, invite_id)
    values (claimed.created_by, current_user_id, claimed.id)
    on conflict (coach_id, client_id) do update
      set invite_id = excluded.invite_id, status = 'active';
  end if;

  return jsonb_build_object('has_access', true, 'invite_label', claimed.label);
end;
$$;

create or replace function public.coach_create_sport_invite(p_label text default null)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  invite_count integer;
  raw_code text;
  display_code text;
  invite_label text;
  new_invite_id uuid;
  new_expires_at timestamptz;
begin
  if not private.current_user_is_coach() then
    raise exception 'Accès coach requis.' using errcode = '42501';
  end if;

  select count(*) into invite_count from private.sport_invites where revoked_at is null;
  if invite_count >= 30 then
    raise exception 'Les 30 places de Coach Sport sont déjà créées.' using errcode = 'P0001';
  end if;

  invite_label := left(coalesce(nullif(trim(p_label), ''), 'Ami ' || (invite_count + 1)), 80);
  raw_code := upper(encode(extensions.gen_random_bytes(7), 'hex'));
  display_code := 'CS-' || substr(raw_code, 1, 4) || '-' || substr(raw_code, 5, 4) || '-' || substr(raw_code, 9, 6);

  insert into private.sport_invites (code_hash, label, created_by)
  values (private.normalized_invite_hash(display_code), invite_label, (select auth.uid()))
  returning id, expires_at into new_invite_id, new_expires_at;

  return jsonb_build_object('invite_id', new_invite_id, 'label', invite_label, 'code', display_code, 'expires_at', new_expires_at);
end;
$$;

create or replace function public.coach_sport_invites()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.current_user_is_coach() then
    raise exception 'Accès coach requis.' using errcode = '42501';
  end if;
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'invite_id', i.id, 'label', i.label, 'created_at', i.created_at, 'expires_at', i.expires_at,
      'used', i.used_by is not null, 'used_at', i.used_at, 'revoked', i.revoked_at is not null,
      'email', u.email
    ) order by i.created_at desc)
    from private.sport_invites i
    left join auth.users u on u.id = i.used_by
    where i.created_by = (select auth.uid())
  ), '[]'::jsonb);
end;
$$;

create or replace function public.coach_revoke_sport_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.current_user_is_coach() then
    raise exception 'Accès coach requis.' using errcode = '42501';
  end if;
  update private.sport_invites
  set revoked_at = now()
  where id = p_invite_id and created_by = (select auth.uid()) and used_by is null;
end;
$$;

-- Le coach voit les dossiers sport de SES clients Coach Sport.
create or replace function private.coach_can_see_sport(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.current_user_is_coach()
    and exists (
      select 1
      from private.sport_assignments a
      join private.sport_state s on s.user_id = a.client_id
      where a.coach_id = (select auth.uid())
        and a.client_id = p_client_id
        and a.status = 'active'
        and s.share_with_coach
    );
$$;

create or replace function public.coach_sport_clients()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.current_user_is_coach() then
    raise exception 'not_coach';
  end if;
  return coalesce((
    select jsonb_agg(row_to_json(c)::jsonb order by c.updated_at desc nulls last)
    from (
      select
        a.client_id,
        coalesce(
          nullif(u.raw_user_meta_data->>'first_name', ''),
          nullif(i.label, ''),
          split_part(u.email, '@', 1)
        ) as label,
        u.email,
        i.label as invite_label,
        s.state->'program'->>'status' as status,
        s.state->'program'->'triage'->>'level' as triage,
        (
          select count(*)
          from jsonb_array_elements(coalesce(s.state->'logs', '[]'::jsonb)) l
          where (l->>'finished')::boolean is true
        ) as sessions,
        s.updated_at
      from private.sport_assignments a
      join auth.users u on u.id = a.client_id
      left join private.sport_invites i on i.id = a.invite_id
      left join private.sport_state s on s.user_id = a.client_id and s.share_with_coach
      where a.coach_id = (select auth.uid())
        and a.status = 'active'
    ) c
  ), '[]'::jsonb);
end;
$$;

-- Seules les personnes qui ont accès à Coach Sport peuvent y enregistrer des données.
create or replace function public.sport_save_my_state(p_state jsonb, p_share_with_coach boolean default true)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select auth.uid()) is null then
    raise exception 'not_authenticated';
  end if;
  if not private.has_sport_access((select auth.uid())) then
    raise exception 'no_sport_access' using errcode = '42501';
  end if;
  if jsonb_typeof(p_state) <> 'object' then
    raise exception 'invalid_state';
  end if;
  insert into private.sport_state (user_id, state, share_with_coach, updated_at)
  values ((select auth.uid()), p_state - 'shareWithCoach', coalesce(p_share_with_coach, true), now())
  on conflict (user_id) do update
    set state = excluded.state,
        share_with_coach = excluded.share_with_coach,
        updated_at = now();
end;
$$;

revoke all on function public.get_sport_access() from public, anon, authenticated;
revoke all on function public.check_sport_invite(text) from public, anon, authenticated;
revoke all on function public.redeem_sport_invite(text) from public, anon, authenticated;
revoke all on function public.coach_create_sport_invite(text) from public, anon, authenticated;
revoke all on function public.coach_sport_invites() from public, anon, authenticated;
revoke all on function public.coach_revoke_sport_invite(uuid) from public, anon, authenticated;
revoke all on function public.coach_sport_clients() from public, anon, authenticated;
revoke all on function public.sport_save_my_state(jsonb, boolean) from public, anon, authenticated;

grant execute on function public.get_sport_access() to authenticated;
grant execute on function public.check_sport_invite(text) to anon, authenticated;
grant execute on function public.redeem_sport_invite(text) to authenticated;
grant execute on function public.coach_create_sport_invite(text) to authenticated;
grant execute on function public.coach_sport_invites() to authenticated;
grant execute on function public.coach_revoke_sport_invite(uuid) to authenticated;
grant execute on function public.coach_sport_clients() to authenticated;
grant execute on function public.sport_save_my_state(jsonb, boolean) to authenticated;
