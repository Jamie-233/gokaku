grant update (user_id, exam, level, task_date) on public.daily_tasks to authenticated;

create function public.merge_daily_task_progress()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  same_questions constant boolean := new.question_ids = old.question_ids;
begin
  if not same_questions and old.outcomes = '{}'::jsonb and old.completed_at is null then
    return new;
  end if;

  new.daily_minutes := old.daily_minutes;
  new.question_ids := old.question_ids;
  new.buckets := old.buckets;
  new.outcomes := (
    select coalesce(jsonb_object_agg(answer.key, answer.value), '{}'::jsonb)
    from jsonb_each(new.outcomes) as answer
    where answer.key = any (old.question_ids)
  ) || old.outcomes;
  new.started_at := least(old.started_at, new.started_at);
  if same_questions then
    new.current_index := greatest(old.current_index, new.current_index);
    new.elapsed_seconds := greatest(old.elapsed_seconds, new.elapsed_seconds);
    new.completed_at := least(old.completed_at, new.completed_at);
  else
    new.current_index := old.current_index;
    new.elapsed_seconds := old.elapsed_seconds;
    new.completed_at := old.completed_at;
  end if;
  return new;
end;
$$;

revoke execute on function public.merge_daily_task_progress() from public, anon, authenticated, service_role;

create trigger daily_tasks_merge_progress before update on public.daily_tasks
  for each row execute function public.merge_daily_task_progress();
