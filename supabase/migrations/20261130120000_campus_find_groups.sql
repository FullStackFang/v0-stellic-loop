-- Find my groups (openspec campus-find-my-groups). Additive and safe to run twice.
-- Rollback: drop table campus_person_interest, campus_group_listing; the tool then answers "not set up yet".
set lock_timeout = '5s';
begin;

-- A group listed on a campus (design D3): only a listed group is ever found. One campus per group. `about` is the
-- organizer's one line; `words` are what it and the group's name give through lib/campus/words.ts.
create table if not exists campus_group_listing (
  org_id uuid not null,
  loop_id uuid not null,
  campus_id uuid not null references campus(id) on delete cascade,
  about text not null check(char_length(btrim(about)) between 1 and 120),
  words text[] not null default '{}',
  listed_by uuid references person(id) on delete set null,
  listed_at timestamptz not null default now(),
  primary key(org_id, loop_id),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
create index if not exists campus_group_listing_campus on campus_group_listing(campus_id);
alter table campus_group_listing enable row level security;
revoke all on campus_group_listing from public, anon, authenticated;

-- Phrases a person chose to keep (design D8): written only by their press of Keep, replacing what was kept before.
create table if not exists campus_person_interest (
  person_id uuid not null references person(id) on delete cascade,
  phrase text not null check(char_length(phrase) between 1 and 40),
  kept_at timestamptz not null default now(),
  primary key(person_id, phrase)
);
alter table campus_person_interest enable row level security;
revoke all on campus_person_interest from public, anon, authenticated;

-- Two new taps (design D7, D8): joining a listed group, and keeping the phrases. Neither names an event.
alter table campus_tap alter column listing_id drop not null;
alter table campus_tap add column if not exists org_id uuid;
alter table campus_tap add column if not exists loop_id uuid;
alter table campus_tap add column if not exists phrases text[];
alter table campus_tap drop constraint if exists campus_tap_action_check;
alter table campus_tap add constraint campus_tap_action_check check(action in ('join','close','group_join','interest_keep'));
alter table campus_tap drop constraint if exists campus_tap_names_its_step;
alter table campus_tap add constraint campus_tap_names_its_step check(
  (action in ('join','close') and listing_id is not null)
  or (action = 'group_join' and org_id is not null and loop_id is not null)
  or (action = 'interest_keep' and phrases is not null and cardinality(phrases) between 1 and 15));

commit;
reset lock_timeout;
