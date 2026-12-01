-- Loopd Pay (openspec group-dues, Part B). Run after 20261201100000_group_dues.sql. Additive and safe to run twice.
-- Rollback: drop table group_pay_account; drop index group_dues_payment_stripe; Loopd Pay then shows "Coming soon".
set lock_timeout = '5s';
begin;

-- A group's own Stripe account (design D7). The group is the merchant: Loopd keeps the account's id and whether
-- Stripe says it can take card payments, and nothing else about it.
create table if not exists group_pay_account (
  org_id uuid not null,
  loop_id uuid not null,
  stripe_account text not null unique check(stripe_account ~ '^acct_[A-Za-z0-9]{6,60}$'),
  ready boolean not null default false,
  connected_by uuid references person(id) on delete set null,
  connected_at timestamptz not null default now(),
  primary key(org_id, loop_id),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
alter table group_pay_account enable row level security;
revoke all on group_pay_account from public, anon, authenticated;

-- One Stripe payment marks one member's dues once (design D9).
create unique index if not exists group_dues_payment_stripe on group_dues_payment(stripe_ref) where stripe_ref is not null;

commit;
reset lock_timeout;
