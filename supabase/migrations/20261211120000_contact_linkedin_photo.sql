-- Contacts get a LinkedIn profile address and a directory photo (openspec people-graph, design D16).
-- The photo is the admin's alone until the person chooses it as their face. Additive and safe to run twice.
-- Rollback: drop table contact_photo; alter table contact drop column linkedin;
set lock_timeout = '5s';
begin;

-- In the one spelling lib/campus/linkedin.ts profileOf writes, as campus_linkedin keeps it.
alter table contact add column if not exists linkedin text
  check(linkedin is null or linkedin ~ '^https://www\.linkedin\.com/in/[^/?#[:space:]]{3,100}$');
create unique index if not exists contact_linkedin on contact(linkedin) where linkedin is not null;

-- One photo per contact, a small square JPEG, kept in the database as the app's other pictures are.
create table if not exists contact_photo (
  contact_id uuid primary key references contact(id) on delete cascade,
  image bytea not null check(octet_length(image) between 100 and 300000),
  source text not null check(source in ('directory','own')),
  added_at timestamptz not null default now()
);
alter table contact_photo enable row level security;
revoke all on contact_photo from public, anon, authenticated;

-- A classmate who already gave their LinkedIn when signing in.
update contact c set linkedin = l.profile from campus_linkedin l
 where c.person_id = l.person_id and c.linkedin is null and l.profile is not null
   and not exists (select 1 from contact other where other.linkedin = l.profile);

commit;
