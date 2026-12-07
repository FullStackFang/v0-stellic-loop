-- Group booking (openspec group-booking). Additive and safe to run twice.
-- Rollback: drop table booking_waiver, booking_account, booking_ticket, booking; /book then says it is not set up yet.
set lock_timeout = '5s';
begin;

-- One outing: a venue, a time, a group price for `need` or more. The organizer pays the venue for everyone (design D3)
-- and is paid back by Venmo, Zelle or cash. `waiver` is the venue's own wording (D6); `punch_every` the loyalty rule (D8).
create table if not exists booking (
  id uuid primary key default gen_random_uuid(),
  organizer_id uuid not null references person(id) on delete cascade,
  title text not null check(char_length(btrim(title)) between 1 and 80),
  venue text not null check(char_length(btrim(venue)) between 1 and 80),
  place text check(char_length(place) <= 120),
  starts_at timestamptz not null,
  tz text not null default 'America/New_York',
  minutes integer not null default 120 check(minutes between 15 and 1440),
  price_cents integer not null check(price_cents between 100 and 100000),
  usual_cents integer check(usual_cents between 100 and 100000),
  need integer not null check(need between 2 and 100),
  most integer check(most between 2 and 200),
  includes text check(char_length(includes) <= 120),
  venmo text check(venmo ~ '^[A-Za-z0-9_-]{5,30}$'),
  zelle text check(char_length(zelle) <= 80),
  cash boolean not null default true,
  venue_email text check(char_length(venue_email) <= 120),
  waiver text check(char_length(waiver) <= 20000),
  perk text check(char_length(perk) <= 80),
  punch_every integer check(punch_every between 2 and 50),
  confirmation text check(char_length(confirmation) <= 60),
  booked_at timestamptz,
  paid_cents integer,
  created_at timestamptz not null default now(),
  cancelled_at timestamptz,
  check(most is null or most >= need),
  check((booked_at is null) = (paid_cents is null))
);
create index if not exists booking_organizer on booking(organizer_id, created_at desc);
alter table booking enable row level security;
revoke all on booking from public, anon, authenticated;

-- One person's ticket (D2). A ticket given back keeps its row and spot number (left_at). `way` and `back` are paying
-- the organizer back (D4): 'said' is the holder's word, 'got' the organizer's. `came_at` is a punch (D8).
create table if not exists booking_ticket (
  booking_id uuid not null references booking(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  spot integer not null check(spot >= 1),
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  way text check(way in ('venmo','zelle','cash')),
  back text check(back in ('said','got')),
  back_at timestamptz,
  came_at timestamptz,
  primary key(booking_id, person_id),
  unique(booking_id, spot),
  check(back is null or way is not null)
);
create index if not exists booking_ticket_person on booking_ticket(person_id);
alter table booking_ticket enable row level security;
revoke all on booking_ticket from public, anon, authenticated;

-- A person's account at a venue (D5), kept across outings there. venue_key = lower(btrim(venue)).
create table if not exists booking_account (
  venue_key text not null check(char_length(venue_key) between 1 and 80),
  person_id uuid not null references person(id) on delete cascade,
  state text not null check(state in ('make','made','linked')),
  member_no text check(char_length(member_no) <= 40),
  at timestamptz not null default now(),
  primary key(venue_key, person_id),
  check((state = 'make') = (member_no is null))
);
alter table booking_account enable row level security;
revoke all on booking_account from public, anon, authenticated;

-- The venue's waiver as one person signed it (D6). text_sha256 is the hash of the wording they saw.
create table if not exists booking_waiver (
  booking_id uuid not null references booking(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  full_name text not null check(char_length(btrim(full_name)) between 2 and 100),
  birth_date date not null,
  phone text not null check(char_length(btrim(phone)) between 7 and 30),
  emergency text not null check(char_length(btrim(emergency)) between 3 and 120),
  signature text not null check(char_length(btrim(signature)) between 2 and 100),
  text_sha256 text not null check(text_sha256 ~ '^[0-9a-f]{64}$'),
  signed_at timestamptz not null default now(),
  primary key(booking_id, person_id)
);
alter table booking_waiver enable row level security;
revoke all on booking_waiver from public, anon, authenticated;

commit;
reset lock_timeout;
