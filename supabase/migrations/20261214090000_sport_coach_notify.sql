-- Coach Sport : prévenir le coach par e-mail quand un programme attend sa validation.
-- Le Worker Cloudflare appelle cette fonction (clé serveur uniquement) après avoir vérifié
-- l'identité du client. Elle relit l'état en base et n'autorise qu'un e-mail par programme,
-- avec un plafond de 5 e-mails par client et par jour.

create table if not exists private.sport_coach_notices (
  client_id uuid not null references auth.users(id) on delete cascade,
  program_key text not null,
  status text not null,
  created_at timestamptz not null default now(),
  primary key (client_id, program_key, status)
);

alter table private.sport_coach_notices enable row level security;
revoke all on private.sport_coach_notices from public, anon, authenticated;

create or replace function public.sport_claim_coach_notice(p_client_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_state jsonb;
  v_status text;
  v_key text;
  v_label text;
  v_email text;
  v_today int;
  v_inserted int;
begin
  select s.state into v_state
  from private.sport_state s
  where s.user_id = p_client_id and s.share_with_coach;

  v_status := v_state->'program'->>'status';
  if v_status is null or v_status not in ('a_valider', 'bloque') then
    return jsonb_build_object('notify', false, 'reason', 'not_waiting');
  end if;

  -- Seulement pour un client rattaché à un coach (invitation Coach Sport active).
  if not exists (
    select 1 from private.sport_assignments a
    where a.client_id = p_client_id and a.status = 'active'
  ) then
    return jsonb_build_object('notify', false, 'reason', 'no_coach');
  end if;

  v_key := coalesce(nullif(v_state->'program'->>'createdAt', ''), md5((v_state->'program')::text));

  select count(*) into v_today
  from private.sport_coach_notices n
  where n.client_id = p_client_id and n.created_at > now() - interval '1 day';
  if v_today >= 5 then
    return jsonb_build_object('notify', false, 'reason', 'daily_limit');
  end if;

  insert into private.sport_coach_notices (client_id, program_key, status)
  values (p_client_id, v_key, v_status)
  on conflict do nothing;
  get diagnostics v_inserted = row_count;
  if v_inserted = 0 then
    return jsonb_build_object('notify', false, 'reason', 'already_sent');
  end if;

  select
    coalesce(nullif(u.raw_user_meta_data->>'first_name', ''), nullif(i.label, ''), split_part(u.email, '@', 1)),
    u.email
  into v_label, v_email
  from auth.users u
  left join private.sport_assignments a on a.client_id = u.id and a.status = 'active'
  left join private.sport_invites i on i.id = a.invite_id
  where u.id = p_client_id
  limit 1;

  return jsonb_build_object(
    'notify', true,
    'status', v_status,
    'label', v_label,
    'email', v_email,
    'triage', v_state->'program'->'triage'->>'level'
  );
end;
$$;

revoke all on function public.sport_claim_coach_notice(uuid) from public, anon, authenticated;
grant execute on function public.sport_claim_coach_notice(uuid) to service_role;
