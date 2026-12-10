-- Bêta : passage de 10 à 30 places.
-- Seule la limite change ; le reste de la fonction est identique.

create or replace function public.coach_create_beta_invite(p_label text default null)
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

  select count(*) into invite_count
  from private.beta_invites
  where revoked_at is null;

  if invite_count >= 30 then
    raise exception 'Les 30 places de la bêta sont déjà créées.' using errcode = 'P0001';
  end if;

  invite_label := left(coalesce(nullif(trim(p_label), ''), 'Prospect ' || (invite_count + 1)), 80);
  raw_code := upper(encode(extensions.gen_random_bytes(7), 'hex'));
  display_code := 'CN-' || substr(raw_code, 1, 4) || '-' || substr(raw_code, 5, 4) || '-' || substr(raw_code, 9, 6);

  insert into private.beta_invites (code_hash, label, created_by)
  values (private.normalized_invite_hash(display_code), invite_label, (select auth.uid()))
  returning id, expires_at into new_invite_id, new_expires_at;

  return jsonb_build_object(
    'invite_id', new_invite_id,
    'label', invite_label,
    'code', display_code,
    'expires_at', new_expires_at
  );
end;
$$;
