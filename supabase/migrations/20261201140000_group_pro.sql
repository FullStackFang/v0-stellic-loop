-- Organizer Pro (openspec organizer-home, design D6, D7). Additive and safe to run twice.
-- Rollback: drop table group_week_note, group_pro, group_pro_ask; Home then shows the note written from the numbers and no Pro card.
set lock_timeout = '5s';
begin;

-- Who asked for Pro, for which group. No payment is taken: this is the list to tell when Pro opens.
create table if not exists group_pro_ask (
  org_id uuid not null,
  loop_id uuid not null,
  person_id uuid not null references person(id) on delete cascade,
  asked_at timestamptz not null default now(),
  primary key(org_id, loop_id, person_id),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
alter table group_pro_ask enable row level security;
revoke all on group_pro_ask from public, anon, authenticated;

-- A group on Pro. The founder adds a row by hand for a pilot group:
--   insert into group_pro(org_id, loop_id) select org_id, loop_id from emba_group_address where namespace = '<handle>' and retired_at is null;
create table if not exists group_pro (
  org_id uuid not null,
  loop_id uuid not null,
  since timestamptz not null default now(),
  primary key(org_id, loop_id),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
alter table group_pro enable row level security;
revoke all on group_pro from public, anon, authenticated;

-- The note a model wrote for a Pro group, one a week. `week` is the Monday it is for.
create table if not exists group_week_note (
  org_id uuid not null,
  loop_id uuid not null,
  week date not null,
  note text not null check(char_length(note) between 1 and 700),
  model text not null check(char_length(model) between 1 and 80),
  written_at timestamptz not null default now(),
  primary key(org_id, loop_id, week),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
alter table group_week_note enable row level security;
revoke all on group_week_note from public, anon, authenticated;

commit;
reset lock_timeout;
