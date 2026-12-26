create table public.review_checkpoints (
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null references public.questions (id),
  stage smallint not null check (stage between 1 and 3),
  due_at timestamptz not null,
  misses integer not null check (misses between 1 and 1000000),
  progressed_at timestamptz not null,
  check (due_at > progressed_at),
  primary key (user_id, question_id)
);

alter table public.review_checkpoints enable row level security;

revoke all on public.review_checkpoints from anon, authenticated, service_role;
grant select on public.review_checkpoints to authenticated;
grant select, insert, update on public.review_checkpoints to service_role;

create policy review_checkpoints_select_own on public.review_checkpoints
  for select to authenticated
  using (user_id = (select auth.uid()));

create function public.merge_guest_progress(p_user_id uuid, p_entries jsonb)
returns integer
language plpgsql
security invoker
set search_path = ''
as $$
declare
  synced integer;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('guest_progress:' || p_user_id::text, 0));

  with incoming as materialized (
    select entry.*
    from pg_catalog.jsonb_to_recordset(p_entries) as entry(
      question_id text, choice smallint, is_correct boolean, source text, answered_at timestamptz,
      stage smallint, due_at timestamptz, misses integer, progressed_at timestamptz
    )
    join public.questions as question on question.id = entry.question_id
  ),
  saved_checkpoints as (
    insert into public.review_checkpoints (user_id, question_id, stage, due_at, misses, progressed_at)
    select p_user_id, entry.question_id, entry.stage, entry.due_at, entry.misses, entry.progressed_at
    from incoming as entry
    where not entry.is_correct
      and entry.stage between 1 and 3
      and entry.due_at > entry.progressed_at
      and not exists (
        select 1 from public.attempts as attempt
        where attempt.user_id = p_user_id and attempt.question_id = entry.question_id
          and attempt.answered_at >= entry.progressed_at
      )
    on conflict (user_id, question_id) do update
      set stage = excluded.stage,
        due_at = excluded.due_at,
        misses = excluded.misses,
        progressed_at = excluded.progressed_at
      where (excluded.progressed_at, excluded.stage) > (review_checkpoints.progressed_at, review_checkpoints.stage)
    returning question_id
  ),
  saved_attempts as (
    insert into public.attempts (user_id, question_id, choice, is_correct, source, answered_at)
    select p_user_id, entry.question_id, entry.choice, entry.is_correct, entry.source, coalesce(entry.answered_at, now())
    from incoming as entry
    where (entry.stage is null or entry.answered_at is not null)
      and not exists (
        select 1 from public.attempts as attempt
        where attempt.user_id = p_user_id and attempt.question_id = entry.question_id
      )
      and not exists (
        select 1 from public.review_checkpoints as checkpoint
        where checkpoint.user_id = p_user_id and checkpoint.question_id = entry.question_id
      )
    returning question_id
  )
  select count(*) into synced
  from (
    select question_id from saved_checkpoints
    union
    select question_id from saved_attempts
  ) as changed;

  return synced;
end;
$$;

revoke all on function public.merge_guest_progress(uuid, jsonb) from public, anon, authenticated;
grant execute on function public.merge_guest_progress(uuid, jsonb) to service_role;
