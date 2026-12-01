-- Permet au coach de supprimer définitivement une invitation bêta jamais utilisée
-- (en attente, désactivée ou expirée). Une invitation utilisée par un client
-- ne peut pas être supprimée : elle porte son accès bêta.
create or replace function public.coach_delete_beta_invite(p_invite_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not private.current_user_is_coach() then
    raise exception 'Accès coach requis.' using errcode = '42501';
  end if;

  delete from private.beta_invites
  where id = p_invite_id
    and used_by is null;

  if not found then
    raise exception 'Seule une invitation non utilisée peut être supprimée.' using errcode = 'P0001';
  end if;
end;
$$;

revoke all on function public.coach_delete_beta_invite(uuid) from public, anon, authenticated;
grant execute on function public.coach_delete_beta_invite(uuid) to authenticated;
