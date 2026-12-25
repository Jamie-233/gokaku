create table public.social_accounts (
  platform text primary key check (platform in ('youtube')),
  account_id text not null check (account_id <> ''),
  account_name text not null,
  sealed_token text not null check (sealed_token <> ''),
  needs_reconnect boolean not null default false,
  connected_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.social_posts (
  platform text not null check (platform in ('youtube')),
  edition text not null check (edition ~ '^[a-z]{2}(-[a-z]+)?$'),
  post_date date not null,
  question_id text not null check (question_id <> ''),
  status text not null default 'posting' check (status in ('posting', 'published', 'failed')),
  external_id text,
  reason text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (platform, edition, post_date),
  constraint social_posts_published_has_id check (status <> 'published' or external_id is not null)
);

create trigger social_accounts_touch_updated_at before update on public.social_accounts
  for each row execute function public.touch_updated_at();

create trigger social_posts_touch_updated_at before update on public.social_posts
  for each row execute function public.touch_updated_at();

alter table public.social_accounts enable row level security;
alter table public.social_posts enable row level security;

revoke all on public.social_accounts from anon, authenticated, service_role;
revoke all on public.social_posts from anon, authenticated, service_role;

grant select, insert, update, delete on public.social_accounts to service_role;
grant select, insert, update on public.social_posts to service_role;
