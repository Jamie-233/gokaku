insert into public.app_settings (key, value)
values ('study_reminders', '{"enabled": true}'::jsonb)
on conflict (key) do update set value = excluded.value;
