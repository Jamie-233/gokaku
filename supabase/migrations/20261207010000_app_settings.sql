create table public.app_settings (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

create trigger app_settings_touch_updated_at before update on public.app_settings
  for each row execute function public.touch_updated_at();

alter table public.app_settings enable row level security;

revoke all on public.app_settings from anon, authenticated;

create policy app_settings_admin_all on public.app_settings
  for all to authenticated
  using (exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin'))
  with check (exists (select 1 from public.profiles where user_id = auth.uid() and role = 'admin'));
