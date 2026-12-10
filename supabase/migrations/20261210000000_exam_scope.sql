alter table public.entitlements drop constraint entitlements_scope_check;

alter table public.entitlements
  add constraint entitlements_scope_check
  check (scope ~ '^(all|exam:(jlpt|toeic|itpassport|eiken)|level:n[1-5]|mock:n[1-5]-[0-9]{2})$');
