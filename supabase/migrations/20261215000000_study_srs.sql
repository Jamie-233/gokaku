alter table public.user_study_progress
  add column if not exists srs_due_at timestamptz,
  add column if not exists srs_interval_days integer not null default 0 check (srs_interval_days >= 0 and srs_interval_days <= 365),
  add column if not exists srs_ease numeric(4,2) not null default 2.50 check (srs_ease >= 1.30 and srs_ease <= 4.00),
  add column if not exists srs_reps integer not null default 0 check (srs_reps >= 0),
  add column if not exists srs_lapses integer not null default 0 check (srs_lapses >= 0),
  add column if not exists srs_last_reviewed_at timestamptz;

create index if not exists user_study_progress_user_due_idx
  on public.user_study_progress (user_id, item_type, srs_due_at)
  where srs_due_at is not null;
