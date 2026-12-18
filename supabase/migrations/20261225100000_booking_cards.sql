-- Pay only if it goes (openspec pay-if-it-goes). Additive and safe to run twice. Run after 20261206100000_group_booking
-- and 20261201130000_group_pay.

-- An outing may ask for a card at I'm in. `pay_org_id`/`pay_loop_id` name the group whose Stripe account is paid
-- (design D1). `decide_at` is the time the number must be reached by; `went_at` is when it was, and every saved card
-- was charged; `lapsed_at` is when the time passed without it (design D7).
alter table booking add column if not exists card boolean not null default false;
alter table booking add column if not exists pay_org_id uuid;
alter table booking add column if not exists pay_loop_id uuid;
alter table booking add column if not exists decide_at timestamptz;
alter table booking add column if not exists went_at timestamptz;
alter table booking add column if not exists lapsed_at timestamptz;

-- A ticket's card. `stripe_card` is the saved card at Stripe, removed (null) once it is charged, refused or no longer
-- wanted. `held_*` are the terms the holder agreed to when they gave it (design D3): a card is charged only on those.
-- `card_state`: saved (not charged), paid, failed (refused when charged), refunded.
alter table booking_ticket add column if not exists stripe_customer text;
alter table booking_ticket add column if not exists stripe_card text;
alter table booking_ticket add column if not exists card_last4 text check(card_last4 ~ '^[0-9]{4}$');
alter table booking_ticket add column if not exists card_state text check(card_state in ('saved','paid','failed','refunded'));
alter table booking_ticket add column if not exists stripe_pay text;
alter table booking_ticket add column if not exists paid_cents integer check(paid_cents > 0);
alter table booking_ticket add column if not exists held_cents integer;
alter table booking_ticket add column if not exists held_need integer;
alter table booking_ticket add column if not exists held_by timestamptz;
alter table booking_ticket add column if not exists asked_at timestamptz;
create unique index if not exists booking_ticket_pay on booking_ticket(stripe_pay) where stripe_pay is not null;

-- One Stripe customer per person on each group's Stripe account, so a person who joins two outings is one customer there.
create table if not exists pay_customer (
  stripe_account text not null,
  person_id uuid not null references person(id) on delete cascade,
  stripe_customer text not null,
  created_at timestamptz not null default now(),
  primary key(stripe_account, person_id)
);
alter table pay_customer enable row level security;
revoke all on pay_customer from public, anon, authenticated;
