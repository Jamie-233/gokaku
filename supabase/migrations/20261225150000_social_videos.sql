create table public.social_videos (
  post_date date not null,
  edition text not null check (edition ~ '^[a-z]{2}(-[a-z]+)?$'),
  question_id text not null check (question_id <> ''),
  video_key text not null check (video_key like 'social/%'),
  seconds numeric(4, 1) not null check (seconds > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_date, edition)
);

create trigger social_videos_touch_updated_at before update on public.social_videos
  for each row execute function public.touch_updated_at();

alter table public.social_videos enable row level security;

revoke all on public.social_videos from anon, authenticated, service_role;

grant select, insert, update on public.social_videos to service_role;
