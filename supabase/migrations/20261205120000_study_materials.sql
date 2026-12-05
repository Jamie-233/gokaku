create table public.textbooks (
  slug text primary key check (slug ~ '^[a-z0-9][a-z0-9-]{1,48}$'),
  exam text not null default 'jlpt',
  level_range text not null,
  title jsonb not null default '{}'::jsonb,
  description jsonb not null default '{}'::jsonb,
  lesson_count smallint not null default 1 check (lesson_count between 1 and 200),
  sort_order integer not null default 0,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.vocab_entries (
  id text primary key check (id ~ '^N[1-5]-WORD-[0-9]{4}$'),
  exam text not null default 'jlpt',
  level text not null check (level in ('n5', 'n4', 'n3', 'n2', 'n1')),
  word text not null,
  reading text not null default '',
  pitch_accent text,
  part_of_speech text not null default '',
  meaning jsonb not null default '{}'::jsonb,
  usage_notes jsonb not null default '{}'::jsonb,
  examples jsonb not null default '[]'::jsonb,
  audio_id text check (audio_id is null or audio_id ~ '^N[1-5]-WORD-[0-9]{4}$'),
  frequency_tier text not null default 'high' check (frequency_tier in ('high', 'medium', 'low')),
  frequency_rank integer check (frequency_rank is null or frequency_rank > 0),
  tags text[] not null default '{}',
  textbook_slug text references public.textbooks (slug),
  lesson_no smallint check (lesson_no is null or lesson_no between 1 and 200),
  sort_order integer not null default 0,
  is_free boolean not null default false,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.grammar_entries (
  id text primary key check (id ~ '^N[1-5]-GRAM-[0-9]{4}$'),
  exam text not null default 'jlpt',
  level text not null check (level in ('n5', 'n4', 'n3', 'n2', 'n1')),
  pattern text not null,
  reading text not null default '',
  connection text not null default '',
  meaning jsonb not null default '{}'::jsonb,
  usage_notes jsonb not null default '{}'::jsonb,
  examples jsonb not null default '[]'::jsonb,
  frequency_tier text not null default 'high' check (frequency_tier in ('high', 'medium', 'low')),
  tags text[] not null default '{}',
  textbook_slug text references public.textbooks (slug),
  lesson_no smallint check (lesson_no is null or lesson_no between 1 and 200),
  sort_order integer not null default 0,
  is_free boolean not null default false,
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table public.user_study_progress (
  user_id uuid not null references auth.users (id) on delete cascade,
  item_type text not null check (item_type in ('vocab', 'grammar')),
  item_id text not null,
  status text not null check (status in ('learning', 'mastered')),
  updated_at timestamptz not null default now(),
  primary key (user_id, item_type, item_id)
);

create index vocab_entries_exam_level_active_idx
  on public.vocab_entries (exam, level, is_active, sort_order);

create index vocab_entries_textbook_lesson_idx
  on public.vocab_entries (textbook_slug, lesson_no)
  where textbook_slug is not null;

create index grammar_entries_exam_level_active_idx
  on public.grammar_entries (exam, level, is_active, sort_order);

create index grammar_entries_textbook_lesson_idx
  on public.grammar_entries (textbook_slug, lesson_no)
  where textbook_slug is not null;

create index user_study_progress_user_type_idx
  on public.user_study_progress (user_id, item_type);

create trigger textbooks_touch_updated_at before update on public.textbooks
  for each row execute function public.touch_updated_at();

create trigger vocab_entries_touch_updated_at before update on public.vocab_entries
  for each row execute function public.touch_updated_at();

create trigger grammar_entries_touch_updated_at before update on public.grammar_entries
  for each row execute function public.touch_updated_at();

create trigger user_study_progress_touch_updated_at before update on public.user_study_progress
  for each row execute function public.touch_updated_at();

alter table public.textbooks enable row level security;
alter table public.vocab_entries enable row level security;
alter table public.grammar_entries enable row level security;
alter table public.user_study_progress enable row level security;

revoke all on
  public.textbooks, public.vocab_entries, public.grammar_entries, public.user_study_progress
from anon, authenticated, service_role;

grant select, insert, update on
  public.textbooks, public.vocab_entries, public.grammar_entries
to service_role;

grant select, insert, update, delete on public.user_study_progress to service_role, authenticated;

create policy user_study_progress_select_own on public.user_study_progress
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy user_study_progress_insert_own on public.user_study_progress
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy user_study_progress_update_own on public.user_study_progress
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy user_study_progress_delete_own on public.user_study_progress
  for delete to authenticated
  using (user_id = (select auth.uid()));
