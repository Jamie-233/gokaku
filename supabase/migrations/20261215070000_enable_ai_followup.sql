insert into public.app_settings (key, value)
values ('ai_followup_enabled', 'true'::jsonb)
on conflict (key) do update set value = excluded.value;
