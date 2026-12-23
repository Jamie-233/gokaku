alter table public.question_explanations
  add column if not exists option_notes jsonb
  check (option_notes is null or jsonb_typeof(option_notes) = 'object');

alter table public.questions
  add column if not exists evidence text[] not null default '{}';
