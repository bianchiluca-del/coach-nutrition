-- Coach Sport : autorise la nouvelle tâche IA « sport_program » dans le suivi des crédits.
do $$
declare
  c record;
begin
  for c in
    select con.conname
    from pg_constraint con
    join pg_class rel on rel.oid = con.conrelid
    join pg_namespace nsp on nsp.oid = rel.relnamespace
    where nsp.nspname = 'private'
      and rel.relname = 'ai_requests'
      and con.contype = 'c'
      and pg_get_constraintdef(con.oid) like '%task_type%'
  loop
    execute format('alter table private.ai_requests drop constraint %I', c.conname);
  end loop;
end;
$$;

alter table private.ai_requests
  add constraint ai_requests_task_type_check
  check (task_type in ('daily_analysis', 'meal_replacement', 'strategic_adjustment', 'sport_program'));
