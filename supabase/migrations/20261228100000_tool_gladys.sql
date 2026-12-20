-- tool-gladys (openspec/changes/tool-gladys): a vote that chases itself, and signatures.
-- Adds only: localhost and production share this database. Every ask, answer and message stored today still passes.
set lock_timeout='5s';

-- D1, D2: chasing. Null: an ordinary ask, reminded once as before. True: Loopd reminds whoever has not answered at
-- the open, halfway and 24 hours before closing. False: the organizer stopped it; nothing more goes out.
alter table emba_ask add column if not exists chase boolean;

-- Get a vote's "Chosen members": when an ask has rows here, it is put only to these people. No rows: everyone who
-- may post, as before.
create table if not exists emba_ask_voter (
 ask_id uuid not null references emba_ask(id) on delete cascade,
 person_id uuid not null references person(id) on delete cascade,
 primary key(ask_id,person_id)
);
create index if not exists emba_ask_voter_person on emba_ask_voter(person_id);
alter table emba_ask_voter enable row level security;
revoke all on emba_ask_voter from public,anon,authenticated;

-- D2: at most one message per person per chasing ask per day, in the group's timezone. Written as a message is
-- taken to be sent; a second point on the same day finds the row and is skipped.
create table if not exists emba_team_ask_chase (
 ask_id uuid not null references emba_ask(id) on delete cascade,
 person_id uuid not null references person(id) on delete cascade,
 day date not null,
 at timestamptz not null default clock_timestamp(),
 primary key(ask_id,person_id,day)
);
alter table emba_team_ask_chase enable row level security;
revoke all on emba_team_ask_chase from public,anon,authenticated;

-- The halfway reminder of a chasing ask is its own kind, so it does not take the place of the 24-hour one.
alter table emba_reach_message
 drop constraint if exists emba_reach_message_kind_check,
 add constraint emba_reach_message_kind_check check(kind in ('ask_new','ask_reminder','ask_result','announcement','invite','invite_cancel','dues_reminder','ask_maybe','ask_chase'));

-- The ask log (organizer-hub D7) counts a halfway reminder as a reminder too.
create or replace function emba_ask_event_from_reminder() returns trigger language plpgsql set search_path=public as $$
begin
 if new.kind in ('ask_reminder','ask_chase') and new.ask_id is not null and new.state='sent' and old.state is distinct from 'sent' then
  insert into emba_ask_event(org_id,loop_id,ask_id,type,person_id,source) values(new.org_id,new.loop_id,new.ask_id,'ask.reminded',new.person_id,coalesce(new.way,'email'));
 end if;
 return null;
end $$;
revoke all on function emba_ask_event_from_reminder() from public,anon,authenticated;

-- D4: a signature claimed in another tool is confirmed by the organizer. Undo clears both.
alter table emba_ask_answer add column if not exists confirmed_at timestamptz;
alter table emba_ask_answer add column if not exists confirmed_by uuid references person(id) on delete set null;

-- D11: which signing tool a signature ask follows, and what in it: the pasted https link, the BoldSign document id,
-- or the Loopd Sign file's storage key.
alter table emba_ask add column if not exists sign_tool text check(sign_tool in ('boldsign','loopd','link'));
alter table emba_ask add column if not exists sign_ref text check(sign_ref is null or char_length(sign_ref) between 1 and 2000);

-- D12: the coming signing tools' waitlists. One row per group and tool; the count of groups is what is shown.
create table if not exists emba_signing_waitlist (
 org_id uuid not null,
 loop_id uuid not null,
 tool text not null check(tool in ('docusign','dropbox-sign','adobe-sign','pandadoc')),
 person_id uuid references person(id) on delete set null,
 at timestamptz not null default clock_timestamp(),
 primary key(org_id,loop_id,tool),
 foreign key(org_id,loop_id) references emba_group_address(org_id,loop_id) on delete cascade
);
alter table emba_signing_waitlist enable row level security;
revoke all on emba_signing_waitlist from public,anon,authenticated;

reset lock_timeout;
