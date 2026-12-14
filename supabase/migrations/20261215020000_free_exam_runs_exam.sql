alter table public.free_exam_runs
  add column exam text not null default 'jlpt';

alter table public.free_exam_runs
  drop constraint free_exam_runs_pkey,
  drop constraint free_exam_runs_level;

alter table public.free_exam_runs
  add constraint free_exam_runs_pkey primary key (user_id, exam, level),
  add constraint free_exam_runs_level check (public.exam_level_valid(exam, level));
