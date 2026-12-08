create table public.free_exam_runs (
  user_id uuid not null references auth.users (id) on delete cascade,
  level public.level not null,
  started_at timestamptz not null default now(),
  primary key (user_id, level)
);

alter table public.free_exam_runs enable row level security;

revoke all on public.free_exam_runs from anon, authenticated, service_role;

grant select, insert on public.free_exam_runs to service_role;
