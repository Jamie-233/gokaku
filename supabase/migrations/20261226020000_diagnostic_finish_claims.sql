create table public.diagnostic_finish_claims (
  claim_hash text primary key check (claim_hash ~ '^[0-9a-f]{64}$'),
  finished_on date not null,
  claimed_at timestamptz not null default now()
);

alter table public.diagnostic_finish_claims enable row level security;

revoke all on public.diagnostic_finish_claims from anon, authenticated, service_role;
grant select, insert on public.diagnostic_finish_claims to service_role;

create policy diagnostic_finish_claims_select_service on public.diagnostic_finish_claims
  for select to service_role
  using (true);

create policy diagnostic_finish_claims_insert_service on public.diagnostic_finish_claims
  for insert to service_role
  with check (true);

create function public.claim_diagnostic_finish(
  p_user_id uuid,
  p_claim_hash text,
  p_finished_on date,
  p_campaign text,
  p_locale text
) returns boolean
language plpgsql
set search_path = ''
set lock_timeout = '1s'
as $$
declare
  profile_excluded boolean;
  consumed text;
begin
  if p_claim_hash is null or p_claim_hash !~ '^[0-9a-f]{64}$' then
    raise exception 'invalid claim hash' using errcode = '22023';
  end if;

  select (role = 'admin' or is_test) into profile_excluded
  from public.profiles
  where user_id = p_user_id;

  insert into public.diagnostic_finish_claims (claim_hash, finished_on)
    values (p_claim_hash, p_finished_on)
    on conflict (claim_hash) do nothing
    returning claim_hash into consumed;

  if consumed is null then
    return false;
  end if;

  if coalesce(profile_excluded, false) then
    return true;
  end if;

  insert into public.account_diagnostics (user_id, finished_on, campaign, locale)
    values (p_user_id, p_finished_on, p_campaign, p_locale)
    on conflict (user_id) do nothing;

  return true;
end;
$$;

revoke all on function public.claim_diagnostic_finish(uuid, text, date, text, text) from public, anon, authenticated;
grant execute on function public.claim_diagnostic_finish(uuid, text, date, text, text) to service_role;
