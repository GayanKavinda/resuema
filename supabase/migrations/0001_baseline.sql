-- 0001 baseline: account, career data, tasks, business. Rollback: drop the tables in reverse order.
-- RLS policies use (select auth.uid()) so it is evaluated once per query. Every user_id is indexed.
-- NOTE (arch 9.1 #6): these tables reference auth.users. Run the FK check before the first restore drill;
-- if anything references auth.*, the nightly dump must include the auth schema.

create table user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  country text, currency text default 'USD', locale text default 'en', timezone text default 'UTC',
  followup_days int not null default 7 check (followup_days between 1 and 60),
  deletion_requested_at timestamptz,
  created_at timestamptz not null default now()
);

create table user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('user','admin')),
  primary key (user_id, role)
);

create table legal_consents (
  id bigint generated always as identity primary key,
  user_id uuid references auth.users(id) on delete cascade,
  kind text not null, version text not null, accepted_at timestamptz not null default now()
);
create index on legal_consents (user_id);

create table master_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  data jsonb not null check (pg_column_size(data) <= 50000),
  confirmed_at timestamptz,
  updated_at timestamptz not null default now()
);

create table jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  source text not null check (source in ('text','link','image','pdf','sample')),
  raw_text text check (char_length(raw_text) <= 20000), -- kept 60 days, then cleaned
  title text, company text, deadline date,
  dedupe_key text, -- title+company+deadline
  created_at timestamptz not null default now()
);
create index on jobs (user_id, created_at desc);
create index on jobs (user_id, dedupe_key);

create table job_extractions (
  job_id uuid primary key references jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  parsed jsonb not null, prompt_version text not null, confirmed_at timestamptz,
  field_edits text[] not null default '{}' -- field names only, never text
);
create index on job_extractions (user_id);

create table match_results (
  job_id uuid primary key references jobs(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  score int not null check (score between 0 and 100),
  breakdown jsonb not null, gaps jsonb not null default '[]', computed_at timestamptz not null default now()
);
create index on match_results (user_id);

create table tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null,
  status text not null default 'queued' check (status in ('queued','running','waiting_for_lane','done','failed')),
  progress int not null default 0 check (progress between 0 and 100),
  payload jsonb not null default '{}', result jsonb, error text,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create index on tasks (user_id, status);
create index on tasks (created_at); -- cleanup after 7 days

create table plans (
  id text primary key, name text not null, limits jsonb not null, active boolean not null default true
);
create table plan_prices (
  id bigint generated always as identity primary key,
  plan_id text not null references plans(id), currency text not null, amount_cents int not null,
  interval text not null check (interval in ('month','year','pass')), provider text, provider_price_id text
);
create table entitlement_overrides (
  id bigint generated always as identity primary key,
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null, value int, expires_at timestamptz, created_by uuid
);
create index on entitlement_overrides (user_id);
create table usage_counters (
  user_id uuid not null references auth.users(id) on delete cascade,
  metric text not null, period text not null, used int not null default 0,
  primary key (user_id, metric, period)
);

create table leads (
  id bigint generated always as identity primary key,
  email text not null, marketing_consent boolean not null default false,
  ats_report jsonb, created_at timestamptz not null default now() -- deleted after 7 days
);
create index on leads (created_at);

create table email_suppressions (email text primary key, reason text not null, created_at timestamptz not null default now());

insert into plans (id, name, limits) values
  ('free','Free','{"jobs_max":10,"tailorings_per_day":3,"poster_scans_per_month":5,"mock_interviews_per_month":2,"concurrent_ai_tasks":2}');

-- ---------- RLS ----------
alter table user_settings enable row level security;
alter table user_roles enable row level security;
alter table legal_consents enable row level security;
alter table master_profiles enable row level security;
alter table jobs enable row level security;
alter table job_extractions enable row level security;
alter table match_results enable row level security;
alter table tasks enable row level security;
alter table entitlement_overrides enable row level security;
alter table usage_counters enable row level security;
alter table plans enable row level security;
alter table plan_prices enable row level security;
alter table leads enable row level security;          -- no policies: service key only
alter table email_suppressions enable row level security; -- no policies: service key only

create policy own_rows on user_settings for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on master_profiles for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_rows on jobs for all using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));
create policy own_read on job_extractions for select using (user_id = (select auth.uid()));
create policy own_read on match_results for select using (user_id = (select auth.uid()));
create policy own_read on tasks for select using (user_id = (select auth.uid()));
create policy own_read on usage_counters for select using (user_id = (select auth.uid()));
create policy own_read on entitlement_overrides for select using (user_id = (select auth.uid()));
create policy own_read on user_roles for select using (user_id = (select auth.uid()));
create policy own_insert on legal_consents for insert with check (user_id = (select auth.uid()));
create policy own_read on legal_consents for select using (user_id = (select auth.uid()));
create policy public_read on plans for select using (active);
create policy public_read on plan_prices for select using (true);
-- Writes to extractions, matches, tasks, counters, roles, overrides happen server-side with the service key.
