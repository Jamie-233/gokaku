create table public.diagnostic_finish_counts (
  finished_on date not null,
  campaign text not null check (campaign ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  locale text not null check (locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$'),
  finishers integer not null check (finishers > 0),
  primary key (finished_on, campaign, locale)
);

create table public.diagnostic_finish_days (
  finished_on date primary key,
  network_groups integer[] not null default array_fill(0, array[64]) check (cardinality(network_groups) = 64),
  refused integer not null default 0 check (refused >= 0)
);

create table public.account_diagnostics (
  user_id uuid primary key references auth.users (id) on delete cascade,
  finished_on date not null,
  campaign text not null check (campaign ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  locale text not null check (locale ~ '^[a-z]{2,3}(-[A-Za-z0-9]{2,8})?$'),
  linked_at timestamptz not null default now()
);

create table public.purchases (
  stripe_checkout_session_id text primary key check (stripe_checkout_session_id <> ''),
  user_id uuid not null references auth.users (id) on delete cascade,
  amount_minor integer not null check (amount_minor >= 0),
  stripe_payment_intent_id text unique,
  stripe_customer_id text,
  paid_at timestamptz not null,
  refunded_at timestamptz,
  created_at timestamptz not null default now()
);

create index purchases_user_idx on public.purchases (user_id);
create index purchases_customer_idx on public.purchases (stripe_customer_id);

alter table public.profiles add column is_test boolean not null default false;

alter table public.diagnostic_finish_counts enable row level security;
alter table public.diagnostic_finish_days enable row level security;
alter table public.account_diagnostics enable row level security;
alter table public.purchases enable row level security;

revoke all on
  public.diagnostic_finish_counts, public.diagnostic_finish_days, public.account_diagnostics, public.purchases
from anon, authenticated, service_role;

grant select, insert, update on
  public.diagnostic_finish_counts, public.diagnostic_finish_days, public.account_diagnostics, public.purchases
to service_role;

grant select on public.account_diagnostics to authenticated;

create policy account_diagnostics_select_own on public.account_diagnostics
  for select to authenticated
  using (user_id = (select auth.uid()));

create function public.count_diagnostic_finish(
  p_finished_on date,
  p_campaign text,
  p_locale text,
  p_network_group integer,
  p_group_limit integer,
  p_day_limit integer
) returns boolean
language plpgsql
set search_path = ''
set lock_timeout = '1s'
as $$
declare
  today public.diagnostic_finish_days;
begin
  if p_network_group is null or p_network_group not between 1 and 64 then
    raise exception 'network group out of range' using errcode = '22023';
  end if;

  insert into public.diagnostic_finish_days (finished_on) values (p_finished_on) on conflict (finished_on) do nothing;
  select * into today from public.diagnostic_finish_days where finished_on = p_finished_on for update;

  if today.network_groups[p_network_group] >= p_group_limit
    or (select sum(used) from unnest(today.network_groups) as used) >= p_day_limit
  then
    update public.diagnostic_finish_days set refused = refused + 1 where finished_on = p_finished_on and refused < 100000;
    return false;
  end if;

  insert into public.diagnostic_finish_counts as saved (finished_on, campaign, locale, finishers)
    values (p_finished_on, p_campaign, p_locale, 1)
    on conflict (finished_on, campaign, locale) do update set finishers = saved.finishers + 1;
  update public.diagnostic_finish_days
    set network_groups[p_network_group] = network_groups[p_network_group] + 1
    where finished_on = p_finished_on;
  return true;
end;
$$;

revoke all on function public.count_diagnostic_finish(date, text, text, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.count_diagnostic_finish(date, text, text, integer, integer, integer) to service_role;
