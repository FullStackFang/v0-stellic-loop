-- organizer-hub (openspec/changes/organizer-hub): an ask's fewest number, the group's key tool, and the asks' own event log.
-- Adds only: localhost and production share this database.
set lock_timeout='5s';

-- D4: a headcount's fewest number. Met when that many have answered with the ask's first option ("I'm in").
alter table emba_ask add column if not exists min_count integer check(min_count between 1 and 10000);
-- The job that made the ask (lib/tools/jobs.ts), null for an ask written by hand. Tells Home what a headcount's yes and maybe are, and what to offer next.
alter table emba_ask add column if not exists job text check(job ~ '^[a-z][a-z-]{1,30}$');

-- D5: the job pinned large on the group's Home, from the organizer's answer to "What is your biggest headache?".
create table if not exists emba_team_key_tool (
 org_id uuid not null,
 loop_id uuid not null,
 headache text not null check(headache in ('replies','votes','signatures','marketing','other')),
 chosen_by uuid references person(id) on delete set null,
 chosen_at timestamptz not null default clock_timestamp(),
 primary key(org_id,loop_id),
 foreign key(org_id,loop_id) references emba_group_address(org_id,loop_id) on delete cascade
);
alter table emba_team_key_tool enable row level security;
revoke all on emba_team_key_tool from public,anon,authenticated;

-- D7: every ask created, answered, reminded, lapsed, closed and met, with ids and choice numbers only, never text.
-- Written by the triggers below, in the transaction of the change itself, so every path (site, link, assistant,
-- email, WhatsApp, Loopd's own sweeps) is logged the same way. Rows are never edited or deleted; a deleted
-- account clears its person id and nothing else. No foreign key on the ask or group: the log outlives them.
create table if not exists emba_ask_event (
 id bigint generated always as identity primary key,
 org_id uuid not null,
 loop_id uuid not null,
 ask_id uuid not null,
 type text not null check(type in ('ask.created','ask.answered','ask.reminded','ask.lapsed','ask.closed','ask.met')),
 person_id uuid references person(id) on delete set null,
 -- site: on Loopd. link: a share or personal link, or a WhatsApp button. assistant: through a connected assistant.
 -- email / whatsapp: a reminder sent that way. loopd: Loopd did it by itself (the clock, a met number).
 source text not null check(source in ('site','link','assistant','email','whatsapp','loopd')),
 -- The option numbers of an answer, for ask.answered only. Positions, never labels or written answers.
 choices smallint[],
 at timestamptz not null default clock_timestamp()
);
create index if not exists emba_ask_event_ask on emba_ask_event(ask_id,at);
create index if not exists emba_ask_event_group on emba_ask_event(org_id,loop_id,at);
create index if not exists emba_ask_event_person on emba_ask_event(person_id) where person_id is not null;
-- A number is met once per ask.
create unique index if not exists emba_ask_event_met_once on emba_ask_event(ask_id) where type='ask.met';
alter table emba_ask_event enable row level security;
revoke all on emba_ask_event from public,anon,authenticated;

create or replace function emba_ask_event_fixed() returns trigger language plpgsql set search_path=public as $$
begin
 if tg_op='DELETE' then raise exception 'The ask log is not edited' using errcode='23514'; end if;
 if row(new.id,new.org_id,new.loop_id,new.ask_id,new.type,new.source,new.choices,new.at) is distinct from row(old.id,old.org_id,old.loop_id,old.ask_id,old.type,old.source,old.choices,old.at)
    or new.person_id is not null and new.person_id is distinct from old.person_id then
  raise exception 'The ask log is not edited' using errcode='23514';
 end if;
 return new;
end $$;
drop trigger if exists emba_ask_event_fixed on emba_ask_event;
create trigger emba_ask_event_fixed before update or delete on emba_ask_event for each row execute function emba_ask_event_fixed();

-- Created and closed come from the team's change sequence, which knows who acted and through which assistant.
-- A close at or after the closing time is a lapse; Loopd's sweep closes with no actor.
create or replace function emba_ask_event_from_change() returns trigger language plpgsql set search_path=public as $$
declare k emba_ask;
begin
 if new.ask_id is null or new.action not in ('asked','ask_closed') then return null; end if;
 select * into k from emba_ask where id=new.ask_id;
 if not found then return null; end if;
 insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source)
 values(new.org_id,new.loop_id,new.ask_id,
  case when new.action='asked' then 'ask.created' when k.closed_at>=k.closes_at then 'ask.lapsed' else 'ask.closed' end,
  new.actor_id,case when new.client_id is not null then 'assistant' when new.actor_id is null then 'loopd' else 'site' end);
 return null;
end $$;
drop trigger if exists emba_ask_event_from_change on emba_team_change;
create trigger emba_ask_event_from_change after insert on emba_team_change for each row execute function emba_ask_event_from_change();

-- Every answer saved, first or changed, and the moment a fewest number is reached.
create or replace function emba_ask_event_from_answer() returns trigger language plpgsql set search_path=public as $$
declare k emba_ask; yes integer;
begin
 if tg_op='UPDATE' and new.choices is not distinct from old.choices and new.body is not distinct from old.body then return null; end if;
 select * into k from emba_ask where id=new.ask_id;
 if not found then return null; end if;
 insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source,choices)
 values(k.org_id,k.loop_id,k.id,'ask.answered',new.person_id,
  case when new.route in ('assistant','assistant_card') then 'assistant' when new.route='site' then 'site' else 'link' end,new.choices);
 if k.min_count is not null then
  select count(*) into yes from emba_ask_answer a where a.ask_id=k.id and 1=any(a.choices);
  if yes>=k.min_count then
   insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source) values(k.org_id,k.loop_id,k.id,'ask.met',null,'loopd')
   on conflict(ask_id) where type='ask.met' do nothing;
  end if;
 end if;
 return null;
end $$;
drop trigger if exists emba_ask_event_from_answer on emba_ask_answer;
create trigger emba_ask_event_from_answer after insert or update on emba_ask_answer for each row execute function emba_ask_event_from_answer();

-- A reminder, when it has gone out.
create or replace function emba_ask_event_from_reminder() returns trigger language plpgsql set search_path=public as $$
begin
 if new.kind='ask_reminder' and new.ask_id is not null and new.state='sent' and old.state is distinct from 'sent' then
  insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source) values(new.org_id,new.loop_id,new.ask_id,'ask.reminded',new.person_id,coalesce(new.way,'email'));
 end if;
 return null;
end $$;
drop trigger if exists emba_ask_event_from_reminder on emba_reach_message;
create trigger emba_ask_event_from_reminder after update on emba_reach_message for each row execute function emba_ask_event_from_reminder();

revoke all on function emba_ask_event_fixed(),emba_ask_event_from_change(),emba_ask_event_from_answer(),emba_ask_event_from_reminder() from public,anon,authenticated;

reset lock_timeout;
