alter table public.attempts
  add column source text not null default 'practice'
  check (source in ('practice', 'omikuji', 'mistakes', 'mock', 'trial'));

update public.attempts
  set source = 'mock'
  where mock_session_id is not null and source = 'practice';

create index attempts_source_answered_idx
  on public.attempts (source, answered_at desc);
