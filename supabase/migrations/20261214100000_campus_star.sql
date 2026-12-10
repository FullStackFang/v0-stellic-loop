-- One starred plan per campus (public/demo/mockups-find-deals.html, approved 2026-12-10). Only the admin stars; the
-- starred plan sits at the top of Best for you and People, with a star, for everyone at that campus. Once the plan is
-- over it is off the week, so the star has nothing to show; a deleted plan takes its star with it. A table of its own,
-- so nothing about a campus row depends on a listing. Additive and safe to run twice. Rollback: drop table campus_star;
set lock_timeout = '5s';
create table if not exists campus_star (
  campus_id uuid primary key references campus(id) on delete cascade,
  listing_id uuid not null references campus_listing(id) on delete cascade,
  starred_at timestamptz not null default now()
);
alter table campus_star enable row level security;
revoke all on campus_star from public, anon, authenticated;
