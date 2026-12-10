-- Deal pledges: a typed school email says "I'm in" to a group deal (/deal/[slug]), with no sign-in.
-- Additive and safe to run twice. Rollback: drop table deal_pledge; /deal then says it is not set up yet.
set lock_timeout = '5s';
begin;

create table if not exists deal_pledge (
  slug text not null check(slug ~ '^[a-z0-9-]{1,60}$'),
  email text not null check(char_length(email) <= 120 and email = lower(btrim(email))),
  created_at timestamptz not null default now(),
  primary key (slug, email)
);
create index if not exists deal_pledge_slug_at on deal_pledge(slug, created_at);
alter table deal_pledge enable row level security;
revoke all on deal_pledge from public, anon, authenticated;

commit;
