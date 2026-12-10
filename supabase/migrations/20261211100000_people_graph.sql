-- The people graph (openspec people-graph): one contact per email, the admin's ties and group placements, a profile
-- per group for agents, and the records the spring field tests need (stated conditions, random arms, frozen forecasts,
-- check-ins). Server-only: RLS on, every grant revoked. Additive and safe to run twice.
-- Replaces the draft directory_person / directory_tie (20261210100000): their rows, if any, move here and they are dropped.
-- Rollback: drop view attendance_v, assignment_v, open_condition_v, person_tie_v;
--           drop table deal_checkin, turnout_forecast, assignment, stated_condition, group_profile, group_contact, contact_tie, contact;
set lock_timeout = '5s';
begin;

-- D1. One row per email, with or without an account.
create table if not exists contact (
  id uuid primary key default gen_random_uuid(),
  email text not null unique check(char_length(email) between 3 and 120 and email = lower(btrim(email)) and email ~ '^[^[:space:]@]+@[^[:space:]@]+$'),
  -- Set only from a verified sign-in email (D8).
  person_id uuid unique references person(id) on delete set null,
  name text check(char_length(name) <= 120),
  preferred text check(char_length(preferred) <= 60),
  employer text check(char_length(employer) <= 160),
  title text check(char_length(title) <= 200),
  location text check(char_length(location) <= 120),
  cohort text check(cohort ~ '^[a-z0-9-]{1,60}$'),
  -- The admin's judgement: 0 not sure, 1 quiet, 2 joins in, 3 pulls people in.
  pull smallint not null default 0 check(pull between 0 and 3),
  note text not null default '' check(char_length(note) <= 1000),
  source text not null check(source in ('directory','pledge','invite','sign_in')),
  created_at timestamptz not null default now(),
  linked_at timestamptz
);
create index if not exists contact_cohort on contact(cohort, name);

-- D2. Ties the admin states. One per pair, the smaller id first. 1 know, 2 friends, 3 close.
create table if not exists contact_tie (
  a uuid not null references contact(id) on delete cascade,
  b uuid not null references contact(id) on delete cascade,
  strength smallint not null check(strength between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists contact_tie_b on contact_tie(b);

-- D3. The admin's placement of a contact in a group. Grants nothing: membership still needs the person's yes.
create table if not exists group_contact (
  org_id uuid not null,
  loop_id uuid not null,
  contact_id uuid not null references contact(id) on delete cascade,
  role text not null default 'member' check(role in ('member','lead')),
  placed_by uuid references person(id) on delete set null,
  placed_at timestamptz not null default now(),
  primary key (org_id, loop_id, contact_id),
  foreign key (org_id, loop_id) references emba_loop(org_id, id) on delete cascade
);
create index if not exists group_contact_contact on group_contact(contact_id);

-- D4. A group's profile for agents. The shape of both halves lives in lib/people/group-profile.ts (zod).
create table if not exists group_profile (
  org_id uuid not null,
  loop_id uuid not null,
  stated jsonb not null default '{}' check(jsonb_typeof(stated) = 'object'
    and stated - array['job','does','cadence','size','when','budget_cents','decides','threshold'] = '{}'::jsonb),
  derived jsonb not null default '{}' check(jsonb_typeof(derived) = 'object'),
  derived_at timestamptz,
  edited_by uuid references person(id) on delete set null,
  edited_at timestamptz,
  primary key (org_id, loop_id),
  foreign key (org_id, loop_id) references emba_loop(org_id, id) on delete cascade
);

-- D10. A condition as said, as parsed and as corrected (field test 1). Insert, then one answer; never rewritten.
create table if not exists stated_condition (
  id uuid primary key default gen_random_uuid(),
  contact_id uuid not null references contact(id) on delete cascade,
  -- D9: plan:<uuid>, deal:<slug>, listing:<uuid>, want:<uuid>, pact:<key>. Null for a standing condition.
  plan_key text check(plan_key ~ '^(plan|deal|listing|want|pact):[A-Za-z0-9-]{1,80}$'),
  words text not null check(char_length(btrim(words)) between 1 and 500),
  terms jsonb not null check(jsonb_typeof(terms) = 'array'),
  parsed_by text not null check(char_length(parsed_by) between 1 and 80),
  shown_at timestamptz not null default now(),
  answer text check(answer in ('confirmed','corrected','dropped')),
  corrected jsonb check(corrected is null or jsonb_typeof(corrected) = 'array'),
  answered_at timestamptz,
  check((answer is null) = (answered_at is null)),
  check((answer = 'corrected') = (corrected is not null) or answer is null)
);
create index if not exists stated_condition_contact on stated_condition(contact_id, shown_at);
create index if not exists stated_condition_plan on stated_condition(plan_key);

-- D11. Random arms, drawn once per unit and kept (field tests 4 and 5). Stratum = the group, to randomise within a club.
create table if not exists assignment (
  experiment text not null check(experiment ~ '^[a-z0-9-]{1,60}$'),
  unit_key text not null check(char_length(unit_key) between 1 and 120),
  arm text not null check(arm ~ '^[a-z0-9-]{1,40}$'),
  stratum text check(char_length(stratum) <= 120),
  seed text not null check(char_length(seed) <= 80),
  assigned_at timestamptz not null default now(),
  primary key (experiment, unit_key)
);

-- D12. Turnout forecasts, written once before the plan starts and never changed (field test 3).
create table if not exists turnout_forecast (
  plan_key text not null check(plan_key ~ '^(plan|deal|listing|want|pact):[A-Za-z0-9-]{1,80}$'),
  method text not null check(method in ('rsvp','conditions','model')),
  predicted int not null check(predicted >= 0),
  inputs jsonb not null default '{}' check(jsonb_typeof(inputs) = 'object'),
  starts_at timestamptz not null,
  made_at timestamptz not null default now(),
  primary key (plan_key, method),
  check (made_at < starts_at)
);

-- D13. Who came through the door of a deal (QR at the door, or the organizer's tap).
create table if not exists deal_checkin (
  slug text not null check(slug ~ '^[a-z0-9-]{1,60}$'),
  email text not null check(char_length(email) <= 120 and email = lower(btrim(email))),
  how text not null check(how in ('qr','tap')),
  by_person uuid references person(id) on delete set null,
  at timestamptz not null default now(),
  primary key (slug, email)
);

alter table contact enable row level security;
alter table contact_tie enable row level security;
alter table group_contact enable row level security;
alter table group_profile enable row level security;
alter table stated_condition enable row level security;
alter table assignment enable row level security;
alter table turnout_forecast enable row level security;
alter table deal_checkin enable row level security;
revoke all on contact, contact_tie, group_contact, group_profile, stated_condition, assignment, turnout_forecast, deal_checkin from public, anon, authenticated;

-- The draft directory tables: move whatever they hold, then drop them.
do $$ begin
  if to_regclass('public.directory_person') is not null then
    insert into contact (email, name, preferred, employer, title, location, cohort, pull, note, source)
      select email, name, preferred, employer, title, location, cohort, pull, note, 'directory' from directory_person
      on conflict (email) do nothing;
    insert into contact_tie (a, b, strength, updated_at)
      select least(ca.id, cb.id), greatest(ca.id, cb.id), t.strength, t.updated_at
        from directory_tie t join contact ca on ca.email = t.a join contact cb on cb.email = t.b
      on conflict (a, b) do nothing;
    drop table if exists directory_tie;
    drop table directory_person;
  end if;
end $$;

-- Every deal pledger becomes a contact.
insert into contact (email, source) select distinct email, 'pledge' from deal_pledge on conflict (email) do nothing;

-- D2. Stated and observed ties between contacts, one row per pair.
create or replace view person_tie_v as
  with observed as (
    select least(ca.id, cb.id) as a, greatest(ca.id, cb.id) as b, t.events, t.weight, t.last_at
      from campus_tie t join contact ca on ca.person_id::text = t.a join contact cb on cb.person_id::text = t.b
     where t.a_person and t.b_person)
  select coalesce(s.a, o.a) as a, coalesce(s.b, o.b) as b, s.strength as stated, o.events as observed_events,
         o.weight as observed_weight, greatest(s.updated_at, o.last_at) as last_at
    from contact_tie s full join observed o on o.a = s.a and o.b = s.b;

-- D6. Open Go with N conditions in one shape. Deal steps are added in code (openConditions in lib/people/context.ts); pacts later.
create or replace view open_condition_v as
  select 'plan:' || p.id as plan_key, m.person_id, c.id as contact_id, x.kind, x.n, null::uuid as other_contact, 'go_with'::text as source
    from campus_intent_member m
    join campus_intent i on i.id = m.intent_id and i.closed_at is null
    join campus_intent_plan p on p.intent_id = i.id and p.lapsed_at is null
    left join contact c on c.person_id = m.person_id
    cross join lateral (values ('at_least', m.min_people), ('at_most_cents', m.max_cents)) as x(kind, n)
   where m.left_at is null and x.n is not null;

-- D11. Every arm: drawn here, plus the want arm the threshold engine already draws.
create or replace view assignment_v as
  select experiment, unit_key, arm, stratum, assigned_at from assignment
  union all
  select 'threshold-v0', 'want:' || id, arm, case when org_id is null then null else org_id || '/' || loop_id end, created_at from campus_intent;

-- D13. Every check-in Loopd has, in one shape.
create or replace view attendance_v as
  select coalesce('plan:' || p.id, 'listing:' || m.listing_id) as plan_key, m.person_id, c.id as contact_id, m.checked_in_at as at, 'self'::text as how
    from campus_outing_member m left join campus_intent_plan p on p.outing_id = m.outing_id left join contact c on c.person_id = m.person_id
   where m.checked_in_at is not null
  union all
  select 'listing:' || a.listing_id, a.person_id, c.id, a.checked_in_at, 'service'
    from campus_attendance a left join contact c on c.person_id = a.person_id
   where a.checked_in_at is not null and a.hidden_at is null
  union all
  select 'deal:' || d.slug, c.person_id, c.id, d.at, d.how
    from deal_checkin d left join contact c on c.email = d.email;

commit;
