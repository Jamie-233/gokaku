create table public.checkout_reservations (
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope <> ''),
  checkout_session_id text not null unique check (checkout_session_id <> ''),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, scope)
);

create trigger checkout_reservations_touch_updated_at before update on public.checkout_reservations
  for each row execute function public.touch_updated_at();

alter table public.checkout_reservations enable row level security;

revoke all on public.checkout_reservations from anon, authenticated, service_role;

grant select, insert, update on public.checkout_reservations to service_role;
