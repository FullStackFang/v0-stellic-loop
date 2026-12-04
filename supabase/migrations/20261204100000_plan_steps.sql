-- The plan step log (openspec plan-event-log, design D1, D2, D7). Additive and safe to run twice.
-- One row per thing a person does, or the rule does for them, on a plan of a want, with the group as it stood just
-- before it. The app only inserts; it never updates or deletes a row. Server-only, like campus_agent_act.
-- Rollback: drop table campus_plan_step;  (the app goes back to writing nothing on its own)
set lock_timeout = '5s';
begin;

create table if not exists campus_plan_step (
  id bigint generated always as identity primary key,
  intent_id uuid not null references campus_intent(id) on delete cascade,
  -- Null for a step on the want (joined, left, terms) when it had no plan ahead (D4).
  plan_id uuid references campus_intent_plan(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  kind text not null check(kind in ('joined','left','terms','can','cant','stay','going','dropped','again_yes','again_no','checked_in')),
  "by" text not null check("by" in ('person','assistant','rule')),
  at timestamptz not null default now(),
  -- The snapshot, as of just before the step (D3). can_count and going_count are null on a row with no plan.
  can_count int,
  going_count int,
  in_want int not null,
  min_people int,
  max_cents int,
  answer text check(answer is null or answer in ('can','cant'))
);
create index if not exists campus_plan_step_plan on campus_plan_step(plan_id, at);
create index if not exists campus_plan_step_person on campus_plan_step(person_id, at);

alter table campus_plan_step enable row level security;
revoke all on campus_plan_step from public, anon, authenticated;

commit;
