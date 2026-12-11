-- Official clubs (openspec official-club, design D1): the admin's mark on a top-level group. A club may carry the class
-- list (cohort) it was made from; one class list makes one club. Taking the mark back deletes the row: the group, its
-- members and its placements stay. Only a top-level group is marked: the code that writes a row checks it.
-- Server-only: RLS on, every grant revoked. Additive and safe to run twice.
-- Rollback: drop table group_official;
set lock_timeout = '5s';
create table if not exists group_official (
  org_id uuid not null,
  loop_id uuid not null,
  cohort text check(cohort ~ '^[a-z0-9-]{1,60}$'),
  marked_by uuid references person(id) on delete set null,
  marked_at timestamptz not null default now(),
  primary key (org_id, loop_id),
  foreign key (org_id, loop_id) references emba_loop(org_id, id) on delete cascade
);
create unique index if not exists group_official_cohort on group_official(cohort) where cohort is not null;
alter table group_official enable row level security;
revoke all on group_official from public, anon, authenticated;
