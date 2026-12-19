-- tool-members (openspec/changes/tool-members): "I'm in if…" on a group's asks, the maybe that lapses, the nudge,
-- conditions a member keeps for every ask, and a session a member suggests that needs a host.
-- Adds only: localhost and production share this database. Every ask and answer stored today still passes.
set lock_timeout='5s';

-- D1, D2: a member's conditions on their yes. One row per member and ask. What they typed, what Loopd read it as,
-- what they confirmed, and each change they made to the reading. Never shown to anyone but the member: read only by
-- Loopd's server, for that member's own screens and for counting. The yes itself is the answer row, written only
-- once the conditions are confirmed, so an unconfirmed reading never counts.
-- Conditions: {"min_people":int,"max_cost":number,"with_person":uuid,"window":{"from":ts,"to":ts},
--  "max_people":int,"not_with":uuid,"other":text}. The first four are checked; the last three are stored and flagged.
create table if not exists emba_ask_condition (
 ask_id uuid not null references emba_ask(id) on delete cascade,
 person_id uuid not null references person(id) on delete cascade,
 raw text check(raw is null or char_length(raw) between 1 and 400),
 parsed jsonb not null default '{}' check(jsonb_typeof(parsed)='object'),
 conditions jsonb not null default '{}' check(jsonb_typeof(conditions)='object'),
 -- Each change to the reading: {"at":ts,"key":text,"from":any,"to":any}.
 corrections jsonb not null default '[]' check(jsonb_typeof(corrections)='array'),
 confirmed_at timestamptz,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(ask_id,person_id)
);
create index if not exists emba_ask_condition_person on emba_ask_condition(person_id);
alter table emba_ask_condition enable row level security;
revoke all on emba_ask_condition from public,anon,authenticated;

-- Conditions a member keeps for every headcount (member-control's My information). They prefill the conditions step
-- and count on an ask only once confirmed there. Never shown to a group.
create table if not exists person_standing_condition (
 person_id uuid primary key references person(id) on delete cascade,
 raw text check(raw is null or char_length(raw) between 1 and 400),
 conditions jsonb not null default '{}' check(jsonb_typeof(conditions)='object'),
 updated_at timestamptz not null default clock_timestamp()
);
alter table person_standing_condition enable row level security;
revoke all on person_standing_condition from public,anon,authenticated;

-- D6: a nudge. One row per ask, person reminded and day, so two members pressing it the same day send one reminder.
-- Who pressed it is not kept.
create table if not exists emba_ask_nudge (
 ask_id uuid not null references emba_ask(id) on delete cascade,
 person_id uuid not null references person(id) on delete cascade,
 day date not null,
 at timestamptz not null default clock_timestamp(),
 primary key(ask_id,person_id,day)
);
alter table emba_ask_nudge enable row level security;
revoke all on emba_ask_nudge from public,anon,authenticated;

-- Suggest something: a session a member proposes needs a host until someone offers.
alter table emba_ask add column if not exists needs_host boolean not null default false;
alter table emba_ask add column if not exists host_id uuid references person(id) on delete set null;

-- D5: the one warning before a maybe lapses goes out as its own kind of message.
alter table emba_reach_message
 drop constraint if exists emba_reach_message_kind_check,
 add constraint emba_reach_message_kind_check check(kind in ('ask_new','ask_reminder','ask_result','announcement','invite','invite_cancel','dues_reminder','ask_maybe'));

-- The ask log, from answers. Two changes to organizer-hub's version:
-- a maybe Loopd turned into a no (route 'loopd') is logged as ask.lapsed for that person;
-- a fewest number counts only yeses with no confirmed condition here. Those always count, so this never marks a
-- number met too early; a yes with conditions is counted by the app's drop-and-repeat count (lib/asks/settle.ts),
-- which writes ask.met itself.
create or replace function emba_ask_event_from_answer() returns trigger language plpgsql set search_path=public as $$
declare k emba_ask; yes integer;
begin
 if tg_op='UPDATE' and new.choices is not distinct from old.choices and new.body is not distinct from old.body then return null; end if;
 select * into k from emba_ask where id=new.ask_id;
 if not found then return null; end if;
 if new.route='loopd' then
  insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source) values(k.org_id,k.loop_id,k.id,'ask.lapsed',new.person_id,'loopd');
  return null;
 end if;
 insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source,choices)
 values(k.org_id,k.loop_id,k.id,'ask.answered',new.person_id,
  case when new.route in ('assistant','assistant_card') then 'assistant' when new.route='site' then 'site' else 'link' end,new.choices);
 if k.min_count is not null then
  select count(*) into yes from emba_ask_answer a where a.ask_id=k.id and 1=any(a.choices)
   and not exists(select 1 from emba_ask_condition c where c.ask_id=a.ask_id and c.person_id=a.person_id and c.confirmed_at is not null and c.conditions<>'{}'::jsonb);
  if yes>=k.min_count then
   insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source) values(k.org_id,k.loop_id,k.id,'ask.met',null,'loopd')
   on conflict(ask_id) where type='ask.met' do nothing;
  end if;
 end if;
 return null;
end $$;
revoke all on function emba_ask_event_from_answer() from public,anon,authenticated;

reset lock_timeout;
