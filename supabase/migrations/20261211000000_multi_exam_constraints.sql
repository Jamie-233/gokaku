create function public.exam_level_valid(exam text, level text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case exam
    when 'jlpt' then level in ('n5', 'n4', 'n3', 'n2', 'n1')
    when 'toeic' then level = 'all'
    when 'itpassport' then level = 'all'
    when 'eiken' then level in ('3', 'pre2', 'pre2plus', '2', 'pre1', '1')
    else false
  end
$$;

create function public.exam_section_valid(exam text, section text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select case exam
    when 'jlpt' then section in ('VOC', 'GRA', 'REA', 'LIS')
    when 'toeic' then section in ('LIS', 'REA')
    when 'itpassport' then section in ('STR', 'MGT', 'TEC')
    when 'eiken' then section in ('REA', 'LIS', 'WRI')
    else false
  end
$$;

create function public.exam_id_prefix(exam text, level text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case exam
    when 'jlpt' then upper(level)
    when 'toeic' then 'TOEIC'
    when 'itpassport' then 'ITPASS'
    when 'eiken' then 'EIKEN-' || upper(level)
  end
$$;

create function public.exam_mock_prefix(exam text, level text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case exam
    when 'jlpt' then level
    when 'toeic' then 'toeic'
    when 'itpassport' then 'itpassport'
    when 'eiken' then 'eiken-' || level
  end
$$;

alter table public.passages drop constraint passages_id_format;
alter table public.questions drop constraint questions_id_format;
alter table public.mocks drop constraint mocks_id_format;

alter table public.passages
  alter column level type text using level::text,
  alter column section type text using section::text;

alter table public.questions
  alter column level type text using level::text,
  alter column section type text using section::text;

alter table public.mocks
  alter column level type text using level::text;

alter table public.free_exam_runs
  alter column level type text using level::text;

drop type public.level;
drop type public.section;

alter table public.passages
  add constraint passages_exam_level check (public.exam_level_valid(exam, level)),
  add constraint passages_exam_section check (public.exam_section_valid(exam, section)),
  add constraint passages_id_format check (id ~ ('^' || public.exam_id_prefix(exam, level) || '-' || section || '-G[0-9]{3}$'));

alter table public.questions
  add constraint questions_exam_level check (public.exam_level_valid(exam, level)),
  add constraint questions_exam_section check (public.exam_section_valid(exam, section)),
  add constraint questions_id_format check (id ~ ('^' || public.exam_id_prefix(exam, level) || '-' || section || '-[0-9]{4}$'));

alter table public.mocks
  add constraint mocks_exam_level check (public.exam_level_valid(exam, level)),
  add constraint mocks_id_format check (id ~ ('^' || public.exam_mock_prefix(exam, level) || '-[0-9]{2}$'));

alter table public.free_exam_runs
  add constraint free_exam_runs_level check (public.exam_level_valid('jlpt', level));

alter table public.vocab_entries
  drop constraint vocab_entries_id_check,
  drop constraint vocab_entries_level_check,
  drop constraint vocab_entries_audio_id_check;

alter table public.vocab_entries
  add constraint vocab_entries_exam_level check (public.exam_level_valid(exam, level)),
  add constraint vocab_entries_id_format check (id ~ ('^' || public.exam_id_prefix(exam, level) || '-WORD-[0-9]{4}$')),
  add constraint vocab_entries_audio_id_format check (audio_id is null or audio_id ~ ('^' || public.exam_id_prefix(exam, level) || '-WORD-[0-9]{4}$'));

alter table public.grammar_entries
  drop constraint grammar_entries_id_check,
  drop constraint grammar_entries_level_check;

alter table public.grammar_entries
  add constraint grammar_entries_exam_level check (public.exam_level_valid(exam, level)),
  add constraint grammar_entries_id_format check (id ~ ('^' || public.exam_id_prefix(exam, level) || '-GRAM-[0-9]{4}$'));

alter table public.entitlements drop constraint entitlements_scope_check;

alter table public.entitlements
  add constraint entitlements_scope_check
  check (scope ~ '^(all|exam:(jlpt|toeic|itpassport|eiken)|level:n[1-5]|level:eiken:(3|pre2|pre2plus|2|pre1|1)|mock:(n[1-5]|toeic|itpassport|eiken-(3|pre2|pre2plus|2|pre1|1))-[0-9]{2})$');
