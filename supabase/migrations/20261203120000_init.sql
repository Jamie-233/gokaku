create type public.level as enum ('n5', 'n4', 'n3', 'n2', 'n1');
create type public.section as enum ('VOC', 'GRA', 'REA', 'LIS');
create type public.mock_session_status as enum ('in_progress', 'submitted');
create type public.profile_role as enum ('user', 'admin');

create function public.touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if row(new.*) is distinct from row(old.*) then
    new.updated_at := now();
  end if;
  return new;
end;
$$;

create table public.passages (
  id text primary key,
  exam text not null default 'jlpt',
  level public.level not null,
  section public.section not null,
  body text,
  audio_id text,
  image_id text,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint passages_id_format check (id ~ ('^' || upper(level::text) || '-' || section::text || '-G[0-9]{3}$'))
);

create table public.questions (
  id text primary key,
  exam text not null default 'jlpt',
  level public.level not null,
  section public.section not null,
  question_type text not null,
  group_id text references public.passages (id),
  group_order integer,
  stem text,
  choices text[] not null,
  answer smallint not null,
  audio_id text,
  image_id text,
  is_free boolean not null default false,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint questions_id_format check (id ~ ('^' || upper(level::text) || '-' || section::text || '-[0-9]{4}$')),
  constraint questions_choices_count check (array_ndims(choices) = 1 and array_length(choices, 1) between 3 and 4),
  constraint questions_choices_filled check (array_position(choices, null) is null and array_position(choices, '') is null),
  constraint questions_answer_range check (answer between 1 and 4 and answer <= array_length(choices, 1)),
  constraint questions_group_order check ((group_id is null) = (group_order is null) and group_order >= 1),
  constraint questions_group_order_unique unique (group_id, group_order) deferrable initially deferred
);

create table public.question_explanations (
  question_id text not null references public.questions (id),
  language text not null check (language ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$'),
  body text not null check (body <> ''),
  updated_at timestamptz not null default now(),
  primary key (question_id, language)
);

create table public.mocks (
  id text primary key,
  exam text not null default 'jlpt',
  level public.level not null,
  is_active boolean not null default true,
  updated_at timestamptz not null default now(),
  constraint mocks_id_format check (id ~ ('^' || level::text || '-[0-9]{2}$'))
);

create table public.mock_questions (
  mock_id text not null references public.mocks (id),
  position integer not null check (position >= 1),
  question_id text not null references public.questions (id),
  primary key (mock_id, position),
  constraint mock_questions_question_unique unique (mock_id, question_id) deferrable initially deferred
);

create trigger passages_touch_updated_at before update on public.passages
  for each row execute function public.touch_updated_at();
create trigger questions_touch_updated_at before update on public.questions
  for each row execute function public.touch_updated_at();
create trigger question_explanations_touch_updated_at before update on public.question_explanations
  for each row execute function public.touch_updated_at();
create trigger mocks_touch_updated_at before update on public.mocks
  for each row execute function public.touch_updated_at();

create table public.profiles (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role public.profile_role not null default 'user',
  locale text check (locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$'),
  created_at timestamptz not null default now()
);

create function public.create_profile_for_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (user_id) values (new.id);
  return new;
end;
$$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.create_profile_for_new_user();

create table public.mock_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  mock_id text not null references public.mocks (id),
  status public.mock_session_status not null default 'in_progress',
  started_at timestamptz not null default now(),
  submitted_at timestamptz,
  score jsonb,
  constraint mock_sessions_submission check ((status = 'submitted') = (submitted_at is not null))
);

create index mock_sessions_user_started_at_idx on public.mock_sessions (user_id, started_at desc);

create table public.attempts (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users (id) on delete cascade,
  question_id text not null references public.questions (id),
  choice smallint not null check (choice between 1 and 4),
  is_correct boolean not null,
  mock_session_id uuid references public.mock_sessions (id),
  answered_at timestamptz not null default now()
);

create index attempts_user_question_answered_at_idx on public.attempts (user_id, question_id, answered_at desc);
create index attempts_mock_session_idx on public.attempts (mock_session_id) where mock_session_id is not null;

create table public.entitlements (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  scope text not null check (scope ~ '^(all|level:n[1-5]|mock:n[1-5]-[0-9]{2})$'),
  expires_at timestamptz,
  stripe_customer_id text,
  stripe_subscription_id text unique,
  stripe_checkout_session_id text unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index entitlements_user_idx on public.entitlements (user_id);

create trigger entitlements_touch_updated_at before update on public.entitlements
  for each row execute function public.touch_updated_at();

create table public.stripe_events (
  id text primary key,
  type text not null,
  processed_at timestamptz not null default now()
);

alter table public.passages enable row level security;
alter table public.questions enable row level security;
alter table public.question_explanations enable row level security;
alter table public.mocks enable row level security;
alter table public.mock_questions enable row level security;
alter table public.profiles enable row level security;
alter table public.mock_sessions enable row level security;
alter table public.attempts enable row level security;
alter table public.entitlements enable row level security;
alter table public.stripe_events enable row level security;

revoke all on
  public.passages, public.questions, public.question_explanations, public.mocks, public.mock_questions,
  public.profiles, public.mock_sessions, public.attempts, public.entitlements, public.stripe_events
from anon, authenticated, service_role;

revoke all on sequence public.attempts_id_seq from anon, authenticated, service_role;

revoke execute on function public.touch_updated_at(), public.create_profile_for_new_user()
from public, anon, authenticated, service_role;

grant select, insert, update on
  public.passages, public.questions, public.question_explanations, public.mocks, public.mock_questions,
  public.profiles, public.mock_sessions, public.attempts, public.entitlements, public.stripe_events
to service_role;

grant select on public.profiles, public.mock_sessions, public.attempts, public.entitlements to authenticated;
grant update (locale) on public.profiles to authenticated;

create policy profiles_select_own on public.profiles
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy profiles_update_own on public.profiles
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy mock_sessions_select_own on public.mock_sessions
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy attempts_select_own on public.attempts
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy entitlements_select_own on public.entitlements
  for select to authenticated
  using (user_id = (select auth.uid()));
