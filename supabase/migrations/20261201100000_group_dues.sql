-- Group dues, Part A (openspec group-dues). Additive and safe to run twice.
-- Rollback: drop table group_dues_payment, group_dues; the Money page then says "not set up yet".
set lock_timeout = '5s';
begin;

-- One round of dues for a group (design D1). At most one round is live (not ended) per group. `venmo` is the group's
-- Venmo handle when Venmo is on; `manual` is Zelle or cash; `pay` is Loopd Pay (Part B, off until Stripe is connected).
create table if not exists group_dues (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  loop_id uuid not null,
  round text not null check(char_length(btrim(round)) between 1 and 40),
  amount_cents integer not null check(amount_cents between 100 and 50000),
  covers text not null check(covers in ('term','year','once')),
  fee_on text not null default 'member' check(fee_on in ('member','club')),
  venmo text check(venmo ~ '^[A-Za-z0-9_-]{5,30}$'),
  manual boolean not null default false,
  pay boolean not null default false,
  set_by uuid references person(id) on delete set null,
  set_at timestamptz not null default now(),
  ended_at timestamptz,
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
create unique index if not exists group_dues_live on group_dues(org_id, loop_id) where ended_at is null;
create unique index if not exists group_dues_round on group_dues(org_id, loop_id, lower(btrim(round)));
alter table group_dues enable row level security;
revoke all on group_dues from public, anon, authenticated;

-- One member's payment in one round (design D2). No row means not paid. 'said' is a member saying they sent it on
-- Venmo; 'paid' is an owner's or organizer's word (venmo, manual) or Stripe's (pay).
create table if not exists group_dues_payment (
  id uuid primary key default gen_random_uuid(),
  dues_id uuid not null references group_dues(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  way text not null check(way in ('pay','venmo','manual')),
  state text not null check(state in ('said','paid')),
  amount_cents integer not null check(amount_cents > 0),
  said_at timestamptz,
  paid_at timestamptz,
  marked_by uuid references person(id) on delete set null,
  stripe_ref text,
  unique(dues_id, person_id),
  check((state = 'paid') = (paid_at is not null)),
  check(state <> 'said' or way = 'venmo')
);
create index if not exists group_dues_payment_person on group_dues_payment(person_id);
alter table group_dues_payment enable row level security;
revoke all on group_dues_payment from public, anon, authenticated;

-- When each member was last reminded about a round (design D5): at most once in three days.
create table if not exists group_dues_reminder (
  dues_id uuid not null references group_dues(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  reminded_at timestamptz not null default now(),
  primary key(dues_id, person_id)
);
alter table group_dues_reminder enable row level security;
revoke all on group_dues_reminder from public, anon, authenticated;

commit;
reset lock_timeout;
