-- member-control (openspec/changes/member-control): what each group may see of a member, who looked, and deletion
-- with a 30-day undo. Adds only: localhost and production share this database.
-- Rollback: stop reading grants (organizers then see what they saw before); drop table deletion_request, profile_view, person_grant;
--   alter table stated_condition drop column words_purged_at; (words stays nullable).
set lock_timeout='5s';

-- D1. One row per member, group and optional field. Name and email are required by every group and have no row.
-- A field is seen while its row has no revoked_at. A grant on a group covers the groups inside it.
create table if not exists person_grant (
 person_id uuid not null references person(id) on delete cascade,
 org_id uuid not null,
 loop_id uuid not null,
 field text not null check(field in ('photo','phone','linkedin','directory')),
 granted_at timestamptz not null default clock_timestamp(),
 revoked_at timestamptz,
 primary key(person_id,org_id,loop_id,field),
 foreign key(org_id,loop_id) references emba_loop(org_id,id) on delete cascade
);
create index if not exists person_grant_group on person_grant(org_id,loop_id) where revoked_at is null;
alter table person_grant enable row level security;
revoke all on person_grant from public,anon,authenticated;

-- D6. Someone running a group opened a member's profile or exported a roster with them in it. The viewer's role is
-- kept, never who they are. No foreign key on the group: the member keeps the line after the group goes.
create table if not exists profile_view (
 id bigint generated always as identity primary key,
 person_id uuid not null references person(id) on delete cascade,
 org_id uuid not null,
 loop_id uuid not null,
 viewer_role text not null check(viewer_role in ('owner','organizer')),
 kind text not null check(kind in ('profile','roster_export','sheet')),
 at timestamptz not null default clock_timestamp()
);
create index if not exists profile_view_person on profile_view(person_id,at desc);
alter table profile_view enable row level security;
revoke all on profile_view from public,anon,authenticated;

-- D7. A deletion waiting out its 30 days. Removing the row (signing back in, "Keep my account") undoes it.
create table if not exists deletion_request (
 person_id uuid primary key references person(id) on delete cascade,
 requested_at timestamptz not null default clock_timestamp(),
 purge_at timestamptz not null,
 check(purge_at>=requested_at)
);
create index if not exists deletion_request_due on deletion_request(purge_at);
alter table deletion_request enable row level security;
revoke all on deletion_request from public,anon,authenticated;

-- D8. The words of a condition are erased 90 days after its plan closes; the parsed terms stay.
alter table stated_condition alter column words drop not null;
alter table stated_condition add column if not exists words_purged_at timestamptz;

-- Every way into a group (invitation, join link, club, an organizer adding someone) gives the picture grant, as groups
-- see pictures today. A member who turned it off keeps it off: an existing row is left as it is.
create or replace function person_grant_on_role() returns trigger language plpgsql as $$
begin
 if new.revoked_at is null and new.role<>'follower' then
  insert into person_grant(person_id,org_id,loop_id,field) values(new.person_id,new.org_id,new.loop_id,'photo') on conflict do nothing;
 end if;
 return new;
end $$;
drop trigger if exists person_grant_on_role on emba_role;
create trigger person_grant_on_role after insert on emba_role for each row execute function person_grant_on_role();

-- Backfill: what groups see today. Organizers already see each member's picture on Members, so every live role
-- gets a picture grant. Phone, LinkedIn and class-list facts were never shown to a group, so nobody gets those.
insert into person_grant(person_id,org_id,loop_id,field)
select distinct r.person_id,r.org_id,r.loop_id,'photo' from emba_role r
 join emba_membership m on m.org_id=r.org_id and m.person_id=r.person_id and m.revoked_at is null
 where r.revoked_at is null
on conflict do nothing;
