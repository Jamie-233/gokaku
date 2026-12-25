create table public.sign_in_requests (
  key_hash text primary key check (key_hash ~ '^[0-9a-f]{64}$'),
  requests integer not null check (requests >= 0),
  expires_at timestamptz not null
);

create index sign_in_requests_expires_at_idx on public.sign_in_requests (expires_at);

alter table public.sign_in_requests enable row level security;

revoke all on public.sign_in_requests from anon, authenticated, service_role;

grant select, insert, update, delete on public.sign_in_requests to service_role;

create function public.reserve_sign_in_request(
  p_keys text[],
  p_limits integer[],
  p_window_seconds integer
) returns jsonb
language plpgsql
set search_path = ''
set lock_timeout = '1s'
as $$
declare
  entry record;
  used integer;
  resets_at timestamptz;
  blocked_until timestamptz;
  windows jsonb := '{}'::jsonb;
begin
  for entry in
    select pair.key_hash, pair.request_limit
      from unnest(p_keys, p_limits) as pair(key_hash, request_limit)
      order by pair.key_hash
  loop
    insert into public.sign_in_requests as saved (key_hash, requests, expires_at)
      values (entry.key_hash, 0, now() + make_interval(secs => p_window_seconds))
      on conflict (key_hash) do update
        set requests = case when saved.expires_at <= now() then 0 else saved.requests end,
            expires_at = case when saved.expires_at <= now() then excluded.expires_at else saved.expires_at end
      returning saved.requests, saved.expires_at into used, resets_at;
    windows := windows || jsonb_build_object(entry.key_hash, resets_at);
    if used >= entry.request_limit then
      blocked_until := greatest(blocked_until, resets_at);
    end if;
  end loop;

  with expired as (
    select key_hash
      from public.sign_in_requests
      where expires_at <= now()
      order by expires_at
      limit 100
      for update skip locked
  )
  delete from public.sign_in_requests as stale
    using expired
    where stale.key_hash = expired.key_hash;

  if blocked_until is not null then
    return jsonb_build_object(
      'status', 'limited',
      'retry_after', greatest(1, ceil(extract(epoch from blocked_until - now()))::integer)
    );
  end if;

  update public.sign_in_requests set requests = requests + 1 where key_hash = any(p_keys);
  return jsonb_build_object('status', 'ok', 'windows', windows);
end;
$$;

create function public.return_sign_in_request(p_windows jsonb) returns void
language plpgsql
set search_path = ''
set lock_timeout = '1s'
as $$
declare
  entry record;
begin
  for entry in
    select held.key as key_hash, held.value::timestamptz as resets_at
      from jsonb_each_text(p_windows) as held
      order by held.key
  loop
    update public.sign_in_requests as saved
      set requests = saved.requests - 1
      where saved.key_hash = entry.key_hash
        and saved.expires_at = entry.resets_at
        and saved.requests > 0;
  end loop;
end;
$$;

revoke all on function public.reserve_sign_in_request(text[], integer[], integer) from public, anon, authenticated;
revoke all on function public.return_sign_in_request(jsonb) from public, anon, authenticated;
grant execute on function public.reserve_sign_in_request(text[], integer[], integer) to service_role;
grant execute on function public.return_sign_in_request(jsonb) to service_role;
