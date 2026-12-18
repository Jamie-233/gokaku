create table public.mock_question_versions (
  id bigint generated always as identity primary key,
  question_id text not null references public.questions (id),
  fingerprint text not null check (fingerprint ~ '^[0-9a-f]{32}$'),
  section text not null,
  question_type text not null,
  stem text,
  choices text[] not null,
  answer smallint not null check (answer between 1 and 4),
  passage_id text,
  passage_body text,
  transcript text,
  audio_id text,
  image_id text,
  explanations jsonb not null default '{}'::jsonb check (jsonb_typeof(explanations) = 'object'),
  created_at timestamptz not null default now(),
  constraint mock_question_versions_unique unique (question_id, fingerprint)
);

create table public.mock_session_items (
  session_id uuid not null references public.mock_sessions (id) on delete cascade,
  position integer not null check (position >= 1),
  question_id text not null references public.questions (id),
  version_id bigint not null references public.mock_question_versions (id),
  primary key (session_id, position),
  constraint mock_session_items_question_unique unique (session_id, question_id)
);

create index mock_session_items_version_idx on public.mock_session_items (version_id);

create table public.mock_paper_secrets (
  id boolean primary key default true check (id),
  salt text not null default md5(gen_random_uuid()::text || clock_timestamp()::text)
);

insert into public.mock_paper_secrets default values;

alter table public.mock_sessions
  add column paper_size integer check (paper_size is null or paper_size >= 1),
  add column voided_at timestamptz,
  add constraint mock_sessions_voided_unbound check (voided_at is null or (paper_size is null and status = 'in_progress'));

alter table public.mock_paper_secrets enable row level security;
alter table public.mock_question_versions enable row level security;
alter table public.mock_session_items enable row level security;

revoke all on public.mock_paper_secrets, public.mock_question_versions, public.mock_session_items
  from public, anon, authenticated, service_role;
revoke all on sequence public.mock_question_versions_id_seq from public, anon, authenticated, service_role;
grant select on public.mock_question_versions, public.mock_session_items to service_role;

create function public.reject_mock_paper_change()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_table_name = 'mock_sessions' then
    if old.voided_at is not null
      and (new.voided_at is distinct from old.voided_at or new.status is distinct from old.status) then
      raise exception 'voided mock session is closed' using errcode = '42501';
    end if;
    if old.paper_size is not null
      and (new.paper_size is distinct from old.paper_size
        or new.mock_id is distinct from old.mock_id
        or new.user_id is distinct from old.user_id
        or new.started_at is distinct from old.started_at) then
      raise exception 'mock session paper is immutable' using errcode = '42501';
    end if;
    return new;
  end if;
  raise exception '% rows are immutable', tg_table_name using errcode = '42501';
end;
$$;

revoke execute on function public.reject_mock_paper_change() from public, anon, authenticated, service_role;

create trigger mock_question_versions_immutable before update on public.mock_question_versions
  for each row execute function public.reject_mock_paper_change();
create trigger mock_session_items_immutable before update on public.mock_session_items
  for each row execute function public.reject_mock_paper_change();
create trigger mock_sessions_paper_immutable before update on public.mock_sessions
  for each row execute function public.reject_mock_paper_change();

create function public.mock_paper(p_mock_id text)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with entries as (
    select
      mq.position,
      q.id as question_id,
      q.section,
      q.question_type,
      q.stem,
      q.choices,
      q.answer,
      p.id as passage_id,
      p.body as passage_body,
      p.transcript,
      coalesce(q.audio_id, p.audio_id) as audio_id,
      q.image_id,
      coalesce(
        (select jsonb_object_agg(e.language, e.body) from public.question_explanations e where e.question_id = q.id),
        '{}'::jsonb
      ) as explanations
    from public.mocks m
    join public.mock_questions mq on mq.mock_id = m.id
    join public.questions q on q.id = mq.question_id and q.is_active
    left join public.passages p on p.id = q.group_id
    where m.id = p_mock_id and m.is_active
  ),
  fingerprinted as (
    select
      entries.*,
      md5(jsonb_build_array(
        section, question_type, stem, choices, answer, passage_id, passage_body, transcript, audio_id, image_id, explanations
      )::text) as fingerprint
    from entries
  )
  select case when count(*) = 0 then null else jsonb_build_object(
    'key', md5((select salt from public.mock_paper_secrets) || string_agg(
      concat_ws(':', position, question_id, fingerprint), '|' order by position
    )),
    'items', jsonb_agg(jsonb_build_object(
      'position', position,
      'question_id', question_id,
      'fingerprint', fingerprint,
      'section', section,
      'question_type', question_type,
      'stem', stem,
      'choices', to_jsonb(choices),
      'answer', answer,
      'passage_id', passage_id,
      'passage_body', passage_body,
      'transcript', transcript,
      'audio_id', audio_id,
      'image_id', image_id,
      'explanations', explanations
    ) order by position)
  ) end
  from fingerprinted;
$$;

create function public.bind_mock_paper(p_session_id uuid, p_paper jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_size integer;
begin
  insert into public.mock_question_versions (
    question_id, fingerprint, section, question_type, stem, choices, answer,
    passage_id, passage_body, transcript, audio_id, image_id, explanations
  )
  select
    item.question_id, item.fingerprint, item.section, item.question_type, item.stem,
    array(select jsonb_array_elements_text(item.choices)), item.answer,
    item.passage_id, item.passage_body, item.transcript, item.audio_id, item.image_id, item.explanations
  from jsonb_to_recordset(p_paper -> 'items') as item(
    question_id text, fingerprint text, section text, question_type text, stem text, choices jsonb, answer smallint,
    passage_id text, passage_body text, transcript text, audio_id text, image_id text, explanations jsonb
  )
  on conflict (question_id, fingerprint) do nothing;

  insert into public.mock_session_items (session_id, position, question_id, version_id)
  select p_session_id, item.position, item.question_id, version.id
  from jsonb_to_recordset(p_paper -> 'items') as item(position integer, question_id text, fingerprint text)
  join public.mock_question_versions version
    on version.question_id = item.question_id and version.fingerprint = item.fingerprint;
  get diagnostics v_size = row_count;

  if v_size <> jsonb_array_length(p_paper -> 'items') then
    raise exception 'mock paper could not be bound' using errcode = 'P0001';
  end if;

  update public.mock_sessions set paper_size = v_size where id = p_session_id;
  return v_size;
end;
$$;

create function public.start_mock_session(
  p_user_id uuid,
  p_mock_id text,
  p_mode public.mock_mode,
  p_expected_key text,
  p_claim_free_run boolean
)
returns table (status text, session_id uuid, started_at timestamptz, paper_key text)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_mock public.mocks%rowtype;
  v_paper jsonb;
  v_session uuid;
  v_started timestamptz;
begin
  select * into v_mock from public.mocks where id = p_mock_id and is_active;
  v_paper := public.mock_paper(p_mock_id);
  if v_mock.id is null or v_paper is null then
    return query select 'not_found'::text, null::uuid, null::timestamptz, null::text;
    return;
  end if;
  if p_expected_key is not null and p_expected_key <> v_paper ->> 'key' then
    return query select 'paper_changed'::text, null::uuid, null::timestamptz, v_paper ->> 'key';
    return;
  end if;

  if p_claim_free_run then
    insert into public.free_exam_runs (user_id, exam, level)
    values (p_user_id, v_mock.exam, v_mock.level)
    on conflict on constraint free_exam_runs_pkey do nothing;
    if not found then
      return query select 'denied'::text, null::uuid, null::timestamptz, null::text;
      return;
    end if;
  end if;

  insert into public.mock_sessions (user_id, mock_id, mode, status)
  values (p_user_id, p_mock_id, p_mode, 'in_progress')
  returning id, mock_sessions.started_at into v_session, v_started;

  perform public.bind_mock_paper(v_session, v_paper);
  return query select 'started'::text, v_session, v_started, v_paper ->> 'key';
end;
$$;

create function public.submit_mock_session(
  p_session_id uuid,
  p_user_id uuid,
  p_mock_id text,
  p_choices jsonb,
  p_score jsonb,
  p_submitted_at timestamptz
)
returns table (status text, attempt_count integer)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.mock_sessions%rowtype;
  v_count integer;
begin
  select * into v_session
  from public.mock_sessions
  where id = p_session_id and user_id = p_user_id and mock_id = p_mock_id
  for update;
  if not found then
    return query select 'not_found'::text, 0;
    return;
  end if;
  if v_session.status = 'submitted' then
    return query select 'already_submitted'::text, 0;
    return;
  end if;
  if v_session.paper_size is null then
    return query select 'unbound'::text, 0;
    return;
  end if;
  if jsonb_typeof(p_choices) <> 'object' or jsonb_typeof(p_score) <> 'object' then
    raise exception 'invalid submission' using errcode = '22023';
  end if;

  insert into public.attempts (user_id, question_id, choice, is_correct, mock_session_id, source, answered_at)
  select p_user_id, item.question_id, picked.choice, picked.choice = version.answer, p_session_id, 'mock', p_submitted_at
  from public.mock_session_items item
  join public.mock_question_versions version on version.id = item.version_id
  cross join lateral (select (p_choices ->> item.question_id)::smallint as choice) picked
  where item.session_id = p_session_id
    and picked.choice between 1 and array_length(version.choices, 1)
  order by item.position;
  get diagnostics v_count = row_count;

  update public.mock_sessions
  set status = 'submitted', submitted_at = p_submitted_at, score = p_score
  where id = p_session_id;

  return query select 'submitted'::text, v_count;
end;
$$;

create function public.void_unbound_mock_session(p_session_id uuid, p_user_id uuid)
returns table (voided boolean, free_run_restored boolean)
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_session public.mock_sessions%rowtype;
  v_mock public.mocks%rowtype;
  v_restored boolean := false;
begin
  select * into v_session
  from public.mock_sessions
  where id = p_session_id and user_id = p_user_id
  for update;
  if not found or v_session.status <> 'in_progress' or v_session.paper_size is not null then
    return query select false, false;
    return;
  end if;

  if v_session.voided_at is null then
    update public.mock_sessions set voided_at = now() where id = p_session_id;
  end if;

  select * into v_mock from public.mocks where id = v_session.mock_id;
  if v_session.mode = 'exam' and not exists (
    select 1
    from public.mock_sessions other
    join public.mocks other_mock on other_mock.id = other.mock_id
    where other.user_id = p_user_id
      and other.id <> p_session_id
      and other.mode = 'exam'
      and other.voided_at is null
      and other_mock.exam = v_mock.exam
      and other_mock.level = v_mock.level
  ) then
    delete from public.free_exam_runs
    where user_id = p_user_id and exam = v_mock.exam and level = v_mock.level;
    v_restored := found;
  end if;

  return query select true, v_restored;
end;
$$;

revoke execute on function public.mock_paper(text) from public, anon, authenticated;
revoke execute on function public.bind_mock_paper(uuid, jsonb) from public, anon, authenticated, service_role;
revoke execute on function public.start_mock_session(uuid, text, public.mock_mode, text, boolean) from public, anon, authenticated;
revoke execute on function public.submit_mock_session(uuid, uuid, text, jsonb, jsonb, timestamptz) from public, anon, authenticated;
revoke execute on function public.void_unbound_mock_session(uuid, uuid) from public, anon, authenticated;
grant execute on function public.mock_paper(text) to service_role;
grant execute on function public.start_mock_session(uuid, text, public.mock_mode, text, boolean) to service_role;
grant execute on function public.submit_mock_session(uuid, uuid, text, jsonb, jsonb, timestamptz) to service_role;
grant execute on function public.void_unbound_mock_session(uuid, uuid) to service_role;
