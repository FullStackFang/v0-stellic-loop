-- Chip in (openspec chip-in). Run after 20261201130000_group_pay.sql. Additive and safe to run twice.
-- Rollback: drop table group_chip, group_chip_sub, group_chip_in; Chip in then shows "Coming soon" and its pages are not found.
set lock_timeout = '5s';
begin;

-- A group's Chip in settings (design D1). `line` says what the money does; `presets` are the three amounts offered,
-- in cents; the goal is a number of monthly supporters (design D10).
create table if not exists group_chip_in (
  org_id uuid not null,
  loop_id uuid not null,
  "on" boolean not null default false,
  line text not null default '' check(char_length(line) <= 120),
  presets integer[] not null default '{500,1000,2500}' check(cardinality(presets) = 3 and 100 <= all(presets) and 50000 >= all(presets)),
  goal_count integer check(goal_count between 2 and 10000),
  goal_line text not null default '' check(char_length(goal_line) <= 120),
  set_by uuid references person(id) on delete set null,
  set_at timestamptz not null default now(),
  primary key(org_id, loop_id),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
alter table group_chip_in enable row level security;
revoke all on group_chip_in from public, anon, authenticated;

-- One monthly support (design D4): a subscription on the group's own Stripe account. 'late' is a month whose payment
-- failed. `stop_token` is the supporter's own way to stop it, with no account (design D6).
create table if not exists group_chip_sub (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  loop_id uuid not null,
  stripe_sub text not null unique check(stripe_sub ~ '^sub_[A-Za-z0-9]{6,80}$'),
  gift_cents integer not null check(gift_cents between 100 and 50000),
  state text not null default 'active' check(state in ('active','late','ended')),
  stop_token text not null unique check(char_length(stop_token) >= 32),
  started_at timestamptz not null default now(),
  ended_at timestamptz,
  paid_count integer not null default 1,
  last_invoice text,
  last_paid_at timestamptz not null default now(),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
create index if not exists group_chip_sub_group on group_chip_sub(org_id, loop_id, state);
alter table group_chip_sub enable row level security;
revoke all on group_chip_sub from public, anon, authenticated;

-- One gift (design D3), written as 'started' before the giver goes to Stripe's checkout and 'paid' on Stripe's word.
-- `gift_cents` is what the group is meant to receive, `charge_cents` what the card is charged. What the giver typed
-- stays here: only the row's id goes to Stripe. `email` is the one Stripe's checkout collected, for the group's
-- owners and organizers only.
create table if not exists group_chip (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  loop_id uuid not null,
  kind text not null check(kind in ('once','monthly')),
  gift_cents integer not null check(gift_cents between 100 and 50000),
  charge_cents integer not null check(charge_cents >= gift_cents),
  cover boolean not null default false,
  name text not null default '' check(char_length(name) <= 40),
  message text not null default '' check(char_length(message) <= 200),
  private boolean not null default false,
  hidden boolean not null default false,
  person_id uuid references person(id) on delete set null,
  email text check(char_length(email) <= 254),
  state text not null default 'started' check(state in ('started','paid','refunded')),
  stripe_ref text,
  sub_id uuid references group_chip_sub(id) on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  check((state = 'started') = (paid_at is null)),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
-- One Stripe payment marks one gift once (design D5).
create unique index if not exists group_chip_stripe on group_chip(stripe_ref) where stripe_ref is not null;
create index if not exists group_chip_group on group_chip(org_id, loop_id, state, created_at desc);
alter table group_chip enable row level security;
revoke all on group_chip from public, anon, authenticated;

commit;
reset lock_timeout;
