-- A class directory the admin keeps by hand (/c/admin/directory): who is in a cohort, how much each one pulls people
-- in, and who is close to whom. Only the admin reads or edits it; pairing and recommendations read it later.
-- Additive and safe to run twice. Rollback: drop table directory_tie; drop table directory_person;
set lock_timeout = '5s';
begin;

create table if not exists directory_person (
  email text primary key check(char_length(email) <= 120 and email = lower(btrim(email))),
  cohort text not null check(cohort ~ '^[a-z0-9-]{1,60}$'),
  name text not null check(char_length(name) between 1 and 120),
  preferred text check(char_length(preferred) <= 60),
  employer text check(char_length(employer) <= 160),
  title text check(char_length(title) <= 200),
  location text check(char_length(location) <= 120),
  -- How much this person pulls people in: 0 not sure yet, 1 quiet, 2 joins in, 3 pulls people in.
  pull smallint not null default 0 check(pull between 0 and 3),
  note text not null default '' check(char_length(note) <= 1000),
  created_at timestamptz not null default now()
);
create index if not exists directory_person_cohort on directory_person(cohort, name);

-- One row per pair, the smaller email first. 1 know each other, 2 friends, 3 close.
create table if not exists directory_tie (
  a text not null references directory_person(email) on delete cascade,
  b text not null references directory_person(email) on delete cascade,
  strength smallint not null check(strength between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (a, b),
  check (a < b)
);
create index if not exists directory_tie_b on directory_tie(b);

alter table directory_person enable row level security;
alter table directory_tie enable row level security;
revoke all on directory_person, directory_tie from public, anon, authenticated;

commit;
