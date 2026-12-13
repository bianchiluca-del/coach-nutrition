-- Coach Sport : bilan, programme et séances de chaque personne.
-- Table privée : aucun accès direct ; tout passe par des fonctions sécurisées.
-- Le coach ne voit un dossier que si le client lui est attribué ET a accepté le partage.

create table if not exists private.sport_state (
  user_id uuid primary key references auth.users(id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  share_with_coach boolean not null default true,
  updated_at timestamptz not null default now(),
  check (octet_length(state::text) < 2000000)
);

alter table private.sport_state enable row level security;
revoke all on private.sport_state from public, anon, authenticated;

-- Le coach a-t-il accès au dossier sport de ce client ?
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
      from private.coach_client_assignments a
      join private.sport_state s on s.user_id = a.client_id
      where a.coach_id = (select auth.uid())
        and a.client_id = p_client_id
        and a.status = 'active'
        and s.share_with_coach
    );
$$;
revoke all on function private.coach_can_see_sport(uuid) from public, anon, authenticated;

create or replace function public.sport_get_my_state()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select s.state || jsonb_build_object('shareWithCoach', s.share_with_coach)
  from private.sport_state s
  where s.user_id = (select auth.uid());
$$;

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
    select jsonb_agg(row_to_json(c)::jsonb order by c.updated_at desc)
    from (
      select
        a.client_id,
        coalesce(
          nullif(u.raw_user_meta_data->>'first_name', ''),
          nullif(u.raw_user_meta_data->>'name', ''),
          split_part(u.email, '@', 1)
        ) as label,
        s.state->'program'->>'status' as status,
        s.state->'program'->'triage'->>'level' as triage,
        (
          select count(*)
          from jsonb_array_elements(coalesce(s.state->'logs', '[]'::jsonb)) l
          where (l->>'finished')::boolean is true
        ) as sessions,
        s.updated_at
      from private.coach_client_assignments a
      join private.sport_state s on s.user_id = a.client_id and s.share_with_coach
      join auth.users u on u.id = a.client_id
      where a.coach_id = (select auth.uid())
        and a.status = 'active'
    ) c
  ), '[]'::jsonb);
end;
$$;

create or replace function public.coach_sport_get_client(p_client_id uuid)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not private.coach_can_see_sport(p_client_id) then
    raise exception 'not_allowed';
  end if;
  return (select s.state from private.sport_state s where s.user_id = p_client_id);
end;
$$;

create or replace function public.coach_sport_save_program(p_client_id uuid, p_program jsonb)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.coach_can_see_sport(p_client_id) then
    raise exception 'not_allowed';
  end if;
  if jsonb_typeof(p_program) <> 'object' or p_program->'days' is null then
    raise exception 'invalid_program';
  end if;
  update private.sport_state
  set state = jsonb_set(state, '{program}', p_program)
              || jsonb_build_object('updatedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"')),
      updated_at = now()
  where user_id = p_client_id;
end;
$$;

revoke all on function public.sport_get_my_state() from public, anon, authenticated;
revoke all on function public.sport_save_my_state(jsonb, boolean) from public, anon, authenticated;
revoke all on function public.coach_sport_clients() from public, anon, authenticated;
revoke all on function public.coach_sport_get_client(uuid) from public, anon, authenticated;
revoke all on function public.coach_sport_save_program(uuid, jsonb) from public, anon, authenticated;

grant execute on function public.sport_get_my_state() to authenticated;
grant execute on function public.sport_save_my_state(jsonb, boolean) to authenticated;
grant execute on function public.coach_sport_clients() to authenticated;
grant execute on function public.coach_sport_get_client(uuid) to authenticated;
grant execute on function public.coach_sport_save_program(uuid, jsonb) to authenticated;
