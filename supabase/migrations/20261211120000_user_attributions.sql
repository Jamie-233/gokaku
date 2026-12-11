create table public.user_attributions (
  user_id uuid primary key references auth.users (id) on delete cascade,
  source text not null check (char_length(source) between 1 and 100),
  medium text check (char_length(medium) <= 100),
  campaign text check (char_length(campaign) <= 100),
  content text check (char_length(content) <= 100),
  term text check (char_length(term) <= 100),
  referrer text check (char_length(referrer) <= 100),
  landing_path text check (char_length(landing_path) <= 200),
  country text check (country ~ '^[A-Z]{2}$'),
  first_seen_at timestamptz,
  created_at timestamptz not null default now()
);

create index user_attributions_source_idx on public.user_attributions (source, medium);

alter table public.user_attributions enable row level security;

revoke all on public.user_attributions from anon, authenticated, service_role;

grant select, insert, update, delete on public.user_attributions to service_role;
grant select on public.user_attributions to authenticated;

create policy user_attributions_select_own on public.user_attributions
  for select to authenticated
  using (user_id = (select auth.uid()));
