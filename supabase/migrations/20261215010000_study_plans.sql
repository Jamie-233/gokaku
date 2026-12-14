create table public.study_plans (
  user_id uuid primary key references auth.users (id) on delete cascade,
  exam text not null,
  level text not null,
  exam_date date not null,
  reminder_enabled boolean not null default false,
  reminder_hour smallint check (reminder_hour between 0 and 23),
  timezone text check (char_length(timezone) <= 64),
  unsubscribe_token uuid not null unique default gen_random_uuid(),
  updated_at timestamptz not null default now(),
  constraint study_plans_level check (public.exam_level_valid(exam, level))
);

alter table public.study_plans enable row level security;

revoke all on public.study_plans from anon, authenticated, service_role;

grant select, insert, update, delete on public.study_plans to service_role;
grant select, delete on public.study_plans to authenticated;
grant insert (user_id, exam, level, exam_date, reminder_enabled, reminder_hour, timezone, updated_at) on public.study_plans to authenticated;
grant update (user_id, exam, level, exam_date, reminder_enabled, reminder_hour, timezone, updated_at) on public.study_plans to authenticated;

create policy study_plans_select_own on public.study_plans
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy study_plans_insert_own on public.study_plans
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy study_plans_update_own on public.study_plans
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy study_plans_delete_own on public.study_plans
  for delete to authenticated
  using (user_id = (select auth.uid()));
