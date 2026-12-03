-- Wants with each person's own conditions (openspec conditional-intents, design D1). Additive and safe to run twice.
-- Rollback: set INTENT_READER_MODEL, INTENT_MAIL_SENDING and INTENT_ARMS off, then
--   delete from campus_tap where action in ('want_post','want_join');
--   alter table campus_tap drop column intent_id, drop column want;  (and put back the two checks of 20261130120000)
--   drop table campus_intent_mail, campus_agent_act, campus_intent_reading, campus_plan_answer, campus_intent_plan,
--   campus_intent_member, campus_intent_tag, campus_intent;
-- Plans made on wants are ordinary campus listings with their outings, and stay as ordinary plans.
set lock_timeout = '5s';
begin;

-- A want: one line of what people want to do. No owner is shown; created_by is kept for limits and abuse only.
-- org_id and loop_id set: a want inside a group, seen only by its members (D11).
create table if not exists campus_intent (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references campus(id) on delete cascade,
  org_id uuid,
  loop_id uuid,
  title text not null check(char_length(title) between 1 and 200),
  words text[] not null default '{}',
  arm text not null default 'threshold' check(arm in ('threshold','open')),
  -- Counted on the founder's trial page; set false for a want made in testing (D9).
  trial boolean not null default true,
  created_by uuid references person(id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  check((org_id is null) = (loop_id is null)),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
create index if not exists campus_intent_open on campus_intent(campus_id) where closed_at is null;
create index if not exists campus_intent_group on campus_intent(org_id, loop_id) where org_id is not null;
create index if not exists campus_intent_by on campus_intent(created_by) where closed_at is null;

create table if not exists campus_intent_tag (
  intent_id uuid not null references campus_intent(id) on delete cascade,
  tag_id uuid not null references campus_tag(id) on delete cascade,
  position smallint not null check(position between 0 and 3),
  primary key(intent_id, tag_id),
  unique(intent_id, position)
);
create index if not exists campus_intent_tag_tag on campus_intent_tag(tag_id);

-- Who is in a want, with their own two conditions. Kept when they leave (left_at), so the trial can count them.
create table if not exists campus_intent_member (
  intent_id uuid not null references campus_intent(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  min_people int not null default 2 check(min_people between 2 and 50),
  max_cents int check(max_cents is null or max_cents between 0 and 1000000),
  via text not null default 'typed' check(via in ('typed','assistant')),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  primary key(intent_id, person_id)
);
create index if not exists campus_intent_member_person on campus_intent_member(person_id) where left_at is null;

-- A plan on a want: a listing with its one outing. added_by is never sent to a page.
create table if not exists campus_intent_plan (
  id uuid primary key default gen_random_uuid(),
  intent_id uuid not null references campus_intent(id) on delete cascade,
  listing_id uuid not null references campus_listing(id) on delete cascade,
  outing_id uuid not null references campus_outing(id) on delete cascade,
  cost_cents int not null default 0 check(cost_cents between 0 and 1000000),
  repeat_of uuid references campus_intent_plan(id) on delete set null,
  added_by uuid references person(id) on delete set null,
  created_at timestamptz not null default now(),
  on_at timestamptz,
  lapsed_at timestamptz,
  unique(intent_id, listing_id),
  unique(listing_id)
);
create index if not exists campus_intent_plan_intent on campus_intent_plan(intent_id);
-- One "same time next week" plan per plan that happened.
create unique index if not exists campus_intent_plan_repeat on campus_intent_plan(repeat_of) where repeat_of is not null;

-- "I can" or "Can't". stayed_at: the person pressed Stay after the count fell under their number (D3).
-- again: their answer to "Same time next week?" on a plan that happened (D8).
create table if not exists campus_plan_answer (
  plan_id uuid not null references campus_intent_plan(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  answer text not null check(answer in ('can','cant')),
  at timestamptz not null default now(),
  stayed_at timestamptz,
  again boolean,
  primary key(plan_id, person_id)
);
create index if not exists campus_plan_answer_person on campus_plan_answer(person_id);

-- What a typed line was read as, and what the person confirmed on Post (null: never posted, so abandoned).
create table if not exists campus_intent_reading (
  id uuid primary key default gen_random_uuid(),
  person_id uuid references person(id) on delete set null,
  intent_id uuid references campus_intent(id) on delete set null,
  line text not null check(char_length(line) between 1 and 500),
  read jsonb not null,
  confirmed jsonb,
  reader text not null check(reader in ('model','rules')),
  model text check(model is null or char_length(model) <= 80),
  at timestamptz not null default now()
);
create index if not exists campus_intent_reading_intent on campus_intent_reading(intent_id) where intent_id is not null;

-- Everything Loopd did, or refused to do, for a person, with the limits it was checked against (D6).
create table if not exists campus_agent_act (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references person(id) on delete cascade,
  intent_id uuid not null references campus_intent(id) on delete cascade,
  plan_id uuid references campus_intent_plan(id) on delete cascade,
  kind text not null check(kind in ('confirm','tell_on','ask','ask_again','offer_spot')),
  outcome text not null check(outcome in ('done','refused')),
  limits jsonb not null,
  reason text check(reason is null or char_length(reason) <= 300),
  at timestamptz not null default now()
);
create index if not exists campus_agent_act_person on campus_agent_act(person_id, intent_id, at);

-- The outbox of the three emails (D7), at most one of each kind per person and plan.
create table if not exists campus_intent_mail (
  id uuid primary key default gen_random_uuid(),
  person_id uuid not null references person(id) on delete cascade,
  plan_id uuid not null references campus_intent_plan(id) on delete cascade,
  kind text not null check(kind in ('asked','on','again')),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text,
  unique(person_id, plan_id, kind)
);
create index if not exists campus_intent_mail_waiting on campus_intent_mail(created_at) where sent_at is null;

-- A person's assistant can say a want, but only the person's press posts or joins it (D12): two more tap steps.
alter table campus_tap add column if not exists intent_id uuid references campus_intent(id) on delete cascade;
alter table campus_tap add column if not exists want jsonb;
alter table campus_tap drop constraint if exists campus_tap_action_check;
alter table campus_tap add constraint campus_tap_action_check check(action in ('join','close','group_join','interest_keep','want_post','want_join'));
alter table campus_tap drop constraint if exists campus_tap_names_its_step;
alter table campus_tap add constraint campus_tap_names_its_step check(
  (action in ('join','close') and listing_id is not null)
  or (action = 'group_join' and org_id is not null and loop_id is not null)
  or (action = 'interest_keep' and phrases is not null and cardinality(phrases) between 1 and 15)
  or (action = 'want_post' and want is not null)
  or (action = 'want_join' and intent_id is not null and want is not null));

alter table campus_intent enable row level security;
alter table campus_intent_tag enable row level security;
alter table campus_intent_member enable row level security;
alter table campus_intent_plan enable row level security;
alter table campus_plan_answer enable row level security;
alter table campus_intent_reading enable row level security;
alter table campus_agent_act enable row level security;
alter table campus_intent_mail enable row level security;
revoke all on campus_intent, campus_intent_tag, campus_intent_member, campus_intent_plan, campus_plan_answer,
  campus_intent_reading, campus_agent_act, campus_intent_mail from public, anon, authenticated;

commit;
