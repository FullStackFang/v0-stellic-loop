-- A club's daily games (openspec club-games-nyt, design D1): This or that and Would you go questions, each member's
-- answers, and the days each member played, for streaks. Who's close keeps saving into contact_tie_mark.
-- Server-only: RLS on, every grant revoked. Additive and safe to run twice.
-- Rollback: drop table game_day, game_answer, game_question; alter table group_profile drop column answered; and put back campus_intent_member's via check
--   (via in ('typed','assistant')) after deleting or updating rows with via = 'game'.
set lock_timeout = '5s';
begin;

-- One question in one club. This or that has two sides; Would you go points at a want.
create table if not exists game_question (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null,
  loop_id uuid not null,
  kind text not null check(kind in ('this_or_that','would_you_go')),
  words text not null check(char_length(btrim(words)) between 1 and 80),
  "left" text check("left" is null or char_length(btrim("left")) between 1 and 24),
  "right" text check("right" is null or char_length(btrim("right")) between 1 and 24),
  intent_id uuid references campus_intent(id) on delete cascade,
  -- The profile field and guess it tests, and how sure the agent was before and after: {field, guess, sure, after}.
  checks jsonb not null default '{}'::jsonb,
  made_by text not null check(made_by in ('model','starter','want','admin')),
  state text not null default 'live' check(state in ('live','settled','stopped')),
  made_at timestamptz not null default now(),
  settled_at timestamptz,
  foreign key (org_id, loop_id) references emba_loop(org_id, id) on delete cascade,
  check((kind = 'this_or_that' and "left" is not null and "right" is not null and intent_id is null)
     or (kind = 'would_you_go' and intent_id is not null and "left" is null and "right" is null))
);
create index if not exists game_question_live on game_question(org_id, loop_id, kind, made_at) where state = 'live';
-- A want is asked about once at a time in a club.
create unique index if not exists game_question_want on game_question(org_id, loop_id, intent_id) where state = 'live' and intent_id is not null;
-- A This or that question is asked once in a club.
create unique index if not exists game_question_words on game_question(org_id, loop_id, lower(words)) where kind = 'this_or_that';
alter table game_question enable row level security;
revoke all on game_question from public, anon, authenticated;

-- One person's answer to one question. Answering again replaces it.
create table if not exists game_answer (
  question_id uuid not null references game_question(id) on delete cascade,
  person_id uuid not null references person(id) on delete cascade,
  side text not null check(side in ('left','right','in','maybe','no','skip')),
  at timestamptz not null default now(),
  primary key (question_id, person_id)
);
create index if not exists game_answer_person on game_answer(person_id, at);
alter table game_answer enable row level security;
revoke all on game_answer from public, anon, authenticated;

-- The games a person finished on one day (in the club's timezone): bits 1 Who's close, 2 This or that, 4 Would you go.
create table if not exists game_day (
  person_id uuid not null references person(id) on delete cascade,
  org_id uuid not null,
  loop_id uuid not null,
  day date not null,
  played smallint not null default 0 check(played between 0 and 7),
  primary key (person_id, org_id, loop_id, day),
  foreign key (org_id, loop_id) references emba_loop(org_id, id) on delete cascade
);
create index if not exists game_day_club on game_day(org_id, loop_id, day);
alter table game_day enable row level security;
revoke all on game_day from public, anon, authenticated;

-- What a club answered, kept beside the profile's stated and derived halves (design D7, written by addProfileEvidence).
alter table group_profile add column if not exists answered jsonb not null default '{}' check(jsonb_typeof(answered) = 'object');

-- I'm in from Would you go is counted as coming from the game (design D6).
alter table campus_intent_member drop constraint if exists campus_intent_member_via_check;
alter table campus_intent_member add constraint campus_intent_member_via_check check(via in ('typed','assistant','game'));

commit;
