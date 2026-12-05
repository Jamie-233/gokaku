alter table public.passages
  add column if not exists transcript text;

alter table public.questions
  add column if not exists tags text[] not null default '{}',
  add column if not exists meta jsonb not null default '{}'::jsonb;

create index if not exists passages_exam_level_section_idx
  on public.passages (exam, level, section);

create index if not exists questions_exam_level_section_active_idx
  on public.questions (exam, level, section, is_active);

create index if not exists mocks_exam_level_idx
  on public.mocks (exam, level);
