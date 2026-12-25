drop function public.reserve_ai_followup(uuid, text, text, text, text, integer, integer, timestamptz, numeric, numeric, numeric, integer);

create function public.reserve_ai_followup(
  p_user_id uuid,
  p_question_id text,
  p_locale text,
  p_question text,
  p_model text,
  p_daily_limit integer,
  p_max_turns integer,
  p_day_start timestamptz,
  p_input_usd_per_mtok numeric,
  p_output_usd_per_mtok numeric,
  p_site_daily_usd numeric,
  p_site_daily_requests integer,
  p_reserved_input_tokens integer default 0,
  p_reserved_output_tokens integer default 0
) returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  used integer;
  turns integer;
  spent numeric;
  reserved_cost numeric;
  reserved_id bigint;
begin
  perform pg_advisory_xact_lock(hashtext('ai_followups'));

  update public.ai_followups
    set question = null, answer = null
    where created_at < now() - interval '90 days' and (question is not null or answer is not null);

  if p_input_usd_per_mtok is null or p_output_usd_per_mtok is null then
    select count(*) into spent from public.ai_followups where created_at >= p_day_start;
    if spent >= p_site_daily_requests then
      return jsonb_build_object('status', 'site_cap', 'used', null);
    end if;
  else
    select coalesce(sum(input_tokens * p_input_usd_per_mtok + output_tokens * p_output_usd_per_mtok), 0) / 1000000
      into spent
      from public.ai_followups
      where created_at >= p_day_start;
    reserved_cost := (p_reserved_input_tokens * p_input_usd_per_mtok + p_reserved_output_tokens * p_output_usd_per_mtok) / 1000000;
    if spent >= p_site_daily_usd or spent + reserved_cost > p_site_daily_usd then
      return jsonb_build_object('status', 'site_cap', 'used', null);
    end if;
  end if;

  select count(*) into used
    from public.ai_followups
    where user_id = p_user_id and created_at >= p_day_start;
  if used >= p_daily_limit then
    return jsonb_build_object('status', 'quota', 'used', used);
  end if;

  select count(*) into turns
    from public.ai_followups
    where user_id = p_user_id and question_id = p_question_id and created_at >= p_day_start;
  if turns >= p_max_turns then
    return jsonb_build_object('status', 'turn_limit', 'used', used);
  end if;

  insert into public.ai_followups (user_id, question_id, locale, question, model, input_tokens, output_tokens)
    values (p_user_id, p_question_id, p_locale, p_question, p_model, p_reserved_input_tokens, p_reserved_output_tokens)
    returning id into reserved_id;
  return jsonb_build_object('status', 'ok', 'id', reserved_id, 'used', used + 1);
end;
$$;

revoke all on function public.reserve_ai_followup(uuid, text, text, text, text, integer, integer, timestamptz, numeric, numeric, numeric, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.reserve_ai_followup(uuid, text, text, text, text, integer, integer, timestamptz, numeric, numeric, numeric, integer, integer, integer) to service_role;
