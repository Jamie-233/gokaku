create function public.replace_mock_questions(p_mock_id text, p_question_ids text[])
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  delete from public.mock_questions where mock_id = p_mock_id;
  insert into public.mock_questions (mock_id, position, question_id)
  select p_mock_id, entry.position::integer, entry.question_id
  from unnest(p_question_ids) with ordinality as entry(question_id, position);
end;
$$;

revoke execute on function public.replace_mock_questions(text, text[]) from public, anon, authenticated;
grant execute on function public.replace_mock_questions(text, text[]) to service_role;

update public.mocks
set is_active = false
where id in (
  'n2-04', 'n2-05', 'n2-06', 'n2-07', 'n2-08', 'n2-09', 'n2-10', 'n2-11', 'n2-12', 'n2-13', 'n2-14',
  'n3-04'
);
