create table public.daily_tasks (
  user_id uuid not null references auth.users (id) on delete cascade,
  exam text not null,
  level text not null,
  task_date date not null,
  daily_minutes smallint not null check (daily_minutes between 5 and 120),
  question_ids text[] not null check (cardinality(question_ids) between 1 and 50),
  buckets jsonb not null default '{}'::jsonb,
  outcomes jsonb not null default '{}'::jsonb,
  current_index smallint not null default 0 check (current_index >= 0),
  elapsed_seconds integer not null default 0 check (elapsed_seconds >= 0),
  started_at timestamptz,
  completed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, exam, level, task_date),
  constraint daily_tasks_exam_level check (public.exam_level_valid(exam, level))
);

create trigger daily_tasks_touch_updated_at before insert or update on public.daily_tasks
  for each row execute function public.touch_updated_at();

alter table public.daily_tasks enable row level security;

revoke all on public.daily_tasks from anon, authenticated, service_role;

grant select, insert, update, delete on public.daily_tasks to service_role;
grant select, delete on public.daily_tasks to authenticated;
grant insert (
  user_id,
  exam,
  level,
  task_date,
  daily_minutes,
  question_ids,
  buckets,
  outcomes,
  current_index,
  elapsed_seconds,
  started_at,
  completed_at
) on public.daily_tasks to authenticated;
grant update (
  daily_minutes,
  question_ids,
  buckets,
  outcomes,
  current_index,
  elapsed_seconds,
  started_at,
  completed_at
) on public.daily_tasks to authenticated;

create policy daily_tasks_select_own on public.daily_tasks
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy daily_tasks_insert_own on public.daily_tasks
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy daily_tasks_update_own on public.daily_tasks
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy daily_tasks_delete_own on public.daily_tasks
  for delete to authenticated
  using (user_id = (select auth.uid()));
