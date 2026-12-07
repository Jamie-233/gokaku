create type public.mock_mode as enum ('study', 'exam');

alter table public.mock_sessions
  add column mode public.mock_mode,
  add column checkpoint_answers jsonb check (checkpoint_answers is null or jsonb_typeof(checkpoint_answers) = 'object');
