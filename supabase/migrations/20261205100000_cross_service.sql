-- The extension as the person's agent across services (openspec browser-agent-cross-service). Additive and safe to run
-- twice. Needs 20261204200000_events_across_cornell.sql.
-- Rollback: nothing reads these tables while the consent is not given; they can stay. To stop every send:
-- update campus_consent set withdrawn_at=now() where withdrawn_at is null;
set lock_timeout = '5s';
begin;

-- D12. The consent given at Connect, with the version of its words. Readers send nothing without the current version.
create table if not exists campus_consent (
  person_id uuid primary key references person(id) on delete cascade,
  version int not null check(version >= 1),
  at timestamptz not null default now(),
  withdrawn_at timestamptz
);

-- D6. An event that came only from a person's attendance on another service.
alter table campus_listing drop constraint if exists campus_listing_origin_check;
alter table campus_listing add constraint campus_listing_origin_check check(origin in ('feed','member','hand','service'));
-- How many guests the service said the event has (Luma's guest_count): a tie at a small event counts more (D8).
alter table campus_listing add column if not exists guest_count int check(guest_count is null or guest_count between 0 and 100000);

-- D5. One event, many links: every page an event is known by on a service.
create table if not exists campus_event_link (
  link text primary key check(link like 'https://%' and char_length(link) between 9 and 2000),
  listing_id uuid not null references campus_listing(id) on delete cascade,
  service text not null check(service in ('luma','posh','eventbrite','campusgroups')),
  -- 'link' when the listing already had this page, 'match' when matched by campus, time, title and place, 'new'.
  matched_by text not null check(matched_by in ('link','match','new')),
  at timestamptz not null default now()
);
create index if not exists campus_event_link_listing on campus_event_link(listing_id);

-- D7. A person's own status on an event, from a service, kept with each change. Checked in: "Did you go?" yes.
create table if not exists campus_attendance (
  person_id uuid not null references person(id) on delete cascade,
  listing_id uuid not null references campus_listing(id) on delete cascade,
  service text not null check(service in ('luma','posh','eventbrite','campusgroups')),
  status text not null check(status in ('going','waitlist','hosting','interested','cancelled')),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  checked_in_at timestamptz,
  hidden_at timestamptz,
  primary key (person_id, listing_id)
);
create index if not exists campus_attendance_listing on campus_attendance(listing_id);
create table if not exists campus_attendance_change (
  id bigint generated always as identity primary key,
  person_id uuid not null references person(id) on delete cascade,
  listing_id uuid not null references campus_listing(id) on delete cascade,
  from_status text,
  to_status text not null,
  at timestamptz not null default now()
);
create index if not exists campus_attendance_change_person on campus_attendance_change(person_id);

-- D2. The guests a person's page showed, as codes: HMAC of the laptop's hash under the server's key. Never a name.
create table if not exists campus_guest_code (
  listing_id uuid not null references campus_listing(id) on delete cascade,
  code text not null check(code ~ '^[0-9a-f]{64}$'),
  seen_at timestamptz not null default now(),
  primary key (listing_id, code)
);
create index if not exists campus_guest_code_code on campus_guest_code(code);
-- D9. A code joined to its person: once, by the first account that sends it as its own.
create table if not exists campus_code_claim (
  code text primary key check(code ~ '^[0-9a-f]{64}$'),
  person_id uuid not null references person(id) on delete cascade,
  service text not null check(service in ('luma','posh','eventbrite','campusgroups')),
  at timestamptz not null default now(),
  unique (person_id, service)
);
-- A second account sending a code already joined: refused, and noted here for the founder.
create table if not exists campus_code_claim_refused (
  id bigint generated always as identity primary key,
  person_id uuid not null references person(id) on delete cascade,
  service text not null,
  at timestamptz not null default now()
);
-- D13. Codes removed on /remove-me: never kept again.
create table if not exists campus_guest_refused (
  code text primary key check(code ~ '^[0-9a-f]{64}$'),
  at timestamptz not null default now()
);

-- D8. Ties from going out together, between people (uuid as text) and codes, a < b. Rebuilt from the rows above.
create table if not exists campus_tie (
  a text not null,
  b text not null,
  a_person boolean not null,
  b_person boolean not null,
  events int not null check(events >= 1),
  weight real not null check(weight >= 0),
  last_at timestamptz not null,
  primary key (a, b),
  check (a < b)
);
create index if not exists campus_tie_b on campus_tie(b);

-- D10. Groups suggested from going out together: shown to their members only, a group only when two accept.
create table if not exists campus_group_suggestion (
  id uuid primary key default gen_random_uuid(),
  campus_id uuid not null references campus(id) on delete cascade,
  name text not null check(char_length(btrim(name)) between 1 and 120),
  -- An existing group to join instead of making one.
  anchor_org_id uuid references emba_organization(id) on delete set null,
  made_org_id uuid references emba_organization(id) on delete set null,
  members_key text not null check(char_length(members_key) between 1 and 2000),
  at timestamptz not null default now(),
  unique (members_key)
);
create table if not exists campus_group_suggestion_member (
  suggestion_id uuid not null references campus_group_suggestion(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  answer text check(answer is null or answer in ('yes','no')),
  at timestamptz,
  primary key (suggestion_id, person_id)
);
create index if not exists campus_group_suggestion_member_person on campus_group_suggestion_member(person_id);

alter table campus_consent enable row level security;
alter table campus_event_link enable row level security;
alter table campus_attendance enable row level security;
alter table campus_attendance_change enable row level security;
alter table campus_guest_code enable row level security;
alter table campus_code_claim enable row level security;
alter table campus_code_claim_refused enable row level security;
alter table campus_guest_refused enable row level security;
alter table campus_tie enable row level security;
alter table campus_group_suggestion enable row level security;
alter table campus_group_suggestion_member enable row level security;
revoke all on campus_consent, campus_event_link, campus_attendance, campus_attendance_change, campus_guest_code, campus_code_claim,
  campus_code_claim_refused, campus_guest_refused, campus_tie, campus_group_suggestion, campus_group_suggestion_member from public, anon, authenticated;

commit;
reset lock_timeout;
