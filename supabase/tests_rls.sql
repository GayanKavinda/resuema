-- RLS harness (arch 7.2): run in CI against local Supabase. Fails loudly if user B can see user A's rows.
begin;
insert into auth.users (id, instance_id, aud, role, email) values
  ('00000000-0000-0000-0000-00000000000a','00000000-0000-0000-0000-000000000000','authenticated','authenticated','a@test.dev'),
  ('00000000-0000-0000-0000-00000000000b','00000000-0000-0000-0000-000000000000','authenticated','authenticated','b@test.dev');
insert into jobs (user_id, source, raw_text) values ('00000000-0000-0000-0000-00000000000a','text','secret job');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"00000000-0000-0000-0000-00000000000b","role":"authenticated"}', true);
do $$ begin
  if (select count(*) from jobs) <> 0 then raise exception 'RLS FAIL: user B can read user A jobs'; end if;
end $$;
rollback;
