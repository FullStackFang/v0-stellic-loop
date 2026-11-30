-- Run by hand on a live database: give up after 5 seconds instead of queueing behind a long transaction.
set lock_timeout='5s';

-- The live count for the pitch demo (lib/campus/pitch-run.ts): one run, "6am run, Arts Quad", that the room tips by
-- pressing I'm in at /run. Nobody signs in: a press is kept with the random number the phone's browser carries (the
-- lp_v cookie of app/c/seen), so one phone counts once, and with the animal face it was given. `round` starts over
-- when the presenter resets; presses from an older round are not counted. Nothing here names a person.
-- Additive: two new tables. Apply after 20261124100000_conga_round.sql. Rollback is dropping both.
create table pitch_run (
 id text primary key check(id ~ '^[a-z0-9-]{1,40}$'),
 need integer not null default 6 check(need between 2 and 200),
 round integer not null default 1
);
create table pitch_run_tap (
 run_id text not null references pitch_run(id) on delete cascade,
 round integer not null,
 visitor text not null check(visitor ~ '^[0-9a-f]{32}$'),
 face text not null check(face ~ '^[0-9]{2}$'),
 at timestamptz not null default now(),
 primary key(run_id, round, visitor)
);
insert into pitch_run(id) values('6am');
alter table pitch_run enable row level security;
alter table pitch_run_tap enable row level security;
revoke all on pitch_run, pitch_run_tap from public,anon,authenticated;

reset lock_timeout;
