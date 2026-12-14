create table public.reminder_sends (
  user_id uuid not null references auth.users (id) on delete cascade,
  sent_on date not null,
  created_at timestamptz not null default now(),
  primary key (user_id, sent_on)
);

alter table public.reminder_sends enable row level security;

revoke all on public.reminder_sends from anon, authenticated, service_role;

grant select, insert, delete on public.reminder_sends to service_role;
