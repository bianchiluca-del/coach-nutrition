-- Coach Sport : la liste des clients montre aussi le courriel et le nom donné au code bêta,
-- pour que le coach sache qui est qui.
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
      from private.coach_client_assignments a
      join private.sport_state s on s.user_id = a.client_id and s.share_with_coach
      join auth.users u on u.id = a.client_id
      left join private.beta_invites i on i.id = a.invite_id
      where a.coach_id = (select auth.uid())
        and a.status = 'active'
    ) c
  ), '[]'::jsonb);
end;
$$;

revoke all on function public.coach_sport_clients() from public, anon, authenticated;
grant execute on function public.coach_sport_clients() to authenticated;
