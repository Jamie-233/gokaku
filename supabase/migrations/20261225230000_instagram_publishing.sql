alter table public.social_accounts
  drop constraint social_accounts_platform_check,
  add constraint social_accounts_platform_check check (platform in ('youtube', 'instagram'));

alter table public.social_posts
  drop constraint social_posts_platform_check,
  add constraint social_posts_platform_check check (platform in ('youtube', 'instagram'));
