create table public.schedule_defaults (
  kind text primary key check (kind in ('daily_question', 'ai_mention_check', 'seo_index_check')),
  enabled boolean not null default true,
  default_time_jst text not null check (default_time_jst ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'),
  weekday integer check (weekday is null or (weekday >= 0 and weekday <= 6)),
  notify_before_minutes integer not null default 120 check (notify_before_minutes >= 0 and notify_before_minutes <= 1440),
  default_platforms text[] not null default '{}',
  notify_email text not null default '',
  updated_at timestamptz not null default now()
);

insert into public.schedule_defaults (kind, enabled, default_time_jst, weekday, notify_before_minutes, default_platforms)
values
  ('daily_question', true, '12:00', null, 180, array['x', 'xiaohongshu', 'instagram', 'youtube_shorts']),
  ('ai_mention_check', true, '10:00', 3, 60, array['chatgpt', 'perplexity', 'gemini', 'google_ai']),
  ('seo_index_check', true, '09:30', 1, 30, array['gsc', 'bing'])
on conflict (kind) do nothing;

create table public.scheduled_tasks (
  id uuid primary key default gen_random_uuid(),
  kind text not null check (kind in ('daily_question', 'ai_mention_check', 'seo_index_check')),
  scheduled_date text not null check (scheduled_date ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$'),
  scheduled_at timestamptz not null,
  status text not null default 'pending_review' check (status in ('pending_review', 'approved', 'published', 'skipped', 'failed')),
  title text not null,
  platforms text[] not null default '{}',
  question_id text,
  payload jsonb not null default '{}'::jsonb,
  notes text not null default '',
  published_urls jsonb not null default '{}'::jsonb,
  notified_at timestamptz,
  approved_at timestamptz,
  published_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (kind, scheduled_date)
);

create index scheduled_tasks_status_scheduled_at_idx on public.scheduled_tasks (status, scheduled_at);
create index scheduled_tasks_scheduled_date_idx on public.scheduled_tasks (scheduled_date desc);

create trigger schedule_defaults_touch_updated_at before update on public.schedule_defaults
  for each row execute function public.touch_updated_at();

create trigger scheduled_tasks_touch_updated_at before update on public.scheduled_tasks
  for each row execute function public.touch_updated_at();

alter table public.schedule_defaults enable row level security;
alter table public.scheduled_tasks enable row level security;

revoke all on public.schedule_defaults, public.scheduled_tasks from anon, authenticated;
grant select, insert, update, delete on public.schedule_defaults, public.scheduled_tasks to authenticated;

create policy schedule_defaults_admin_all on public.schedule_defaults
  for all to authenticated
  using (exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin'))
  with check (exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin'));

create policy scheduled_tasks_admin_all on public.scheduled_tasks
  for all to authenticated
  using (exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin'))
  with check (exists (select 1 from public.profiles where user_id = (select auth.uid()) and role = 'admin'));
