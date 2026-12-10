-- "I'd go with…" (openspec im-in-if, design D3, D4 as trimmed by "Read this first"). A person says Maybe and picks up to
-- three people they would go with; the first of them in makes it on for both. Keyed by event key (deal:<slug>, later
-- listing:<uuid>). Server-only: RLS on, every grant revoked, as deal_pledge. Additive and safe to run twice.
-- Rollback: drop table campus_pact_log, campus_pact_optout, campus_pact_mail, campus_pact_attendance, campus_pact_match,
--           campus_pact_commit, campus_pact, campus_pact_invite, campus_pact_party;
set lock_timeout = '5s';
begin;

-- D3. One identity per person per event. On a deal every party is an email; person_id is for phase 2.
create table if not exists campus_pact_party (
  id uuid primary key default gen_random_uuid(),
  event_key text not null check(event_key ~ '^(deal|listing):[A-Za-z0-9-]{1,80}$'),
  person_id uuid references person(id) on delete set null,
  email text check(char_length(email) <= 254 and email = lower(btrim(email))),
  -- HMAC of the lower-cased address under the server secret (lib/campus/pact.ts emailKey).
  email_key text check(char_length(email_key) between 20 and 100),
  name text check(char_length(btrim(name)) between 1 and 80),
  -- Set when the party pressed a link sent to its address.
  proven_at timestamptz,
  created_at timestamptz not null default now()
);
create unique index if not exists campus_pact_party_email on campus_pact_party(event_key, email_key) where email_key is not null;
create unique index if not exists campus_pact_party_person on campus_pact_party(event_key, person_id) where person_id is not null;

-- One invitation email: a reader, an event, who it named and how many it counted. Its picks point at it.
create table if not exists campus_pact_invite (
  id uuid primary key default gen_random_uuid(),
  event_key text not null check(event_key ~ '^(deal|listing):[A-Za-z0-9-]{1,80}$'),
  reader uuid not null references campus_pact_party(id) on delete cascade,
  named uuid[] not null default '{}',
  counted int not null default 0 check(counted >= 0),
  channel text not null default 'email' check(channel in ('email')),
  queued_at timestamptz not null default now(),
  sent_at timestamptz,
  opened_at timestamptz,
  answered_at timestamptz,
  answer text check(answer in ('yes','no')),
  check((answer is null) = (answered_at is null))
);
create index if not exists campus_pact_invite_reader on campus_pact_invite(reader, queued_at);

-- A pick: a sender wants a recipient there. Never two from the same sender to the same recipient (so never a second message).
create table if not exists campus_pact (
  id uuid primary key default gen_random_uuid(),
  event_key text not null check(event_key ~ '^(deal|listing):[A-Za-z0-9-]{1,80}$'),
  sender uuid not null references campus_pact_party(id) on delete cascade,
  recipient uuid not null references campus_pact_party(id) on delete cascade,
  status text not null default 'pending' check(status in ('pending','accepted','declined','expired','released')),
  source text not null check(source in ('deal','card','link')),
  -- When the pick may go out in an invitation (the wait); null until the sender is proven, or when nothing is to be sent.
  send_after timestamptz,
  invite_id uuid references campus_pact_invite(id) on delete set null,
  created_at timestamptz not null default now(),
  closed_at timestamptz,
  unique (sender, recipient),
  check (sender <> recipient)
);
create index if not exists campus_pact_event on campus_pact(event_key, status);
create index if not exists campus_pact_recipient on campus_pact(recipient, status);

-- Commitments: a row per press, never updated.
create table if not exists campus_pact_commit (
  id bigint generated always as identity primary key,
  event_key text not null check(event_key ~ '^(deal|listing):[A-Za-z0-9-]{1,80}$'),
  party uuid not null references campus_pact_party(id) on delete cascade,
  type text not null check(type in ('in','maybe','cant')),
  source text not null check(source in ('deal','card','panel','link')),
  -- "Say it your way": the person's own line, kept and shown, never acted on.
  words text check(char_length(btrim(words)) between 1 and 280),
  at timestamptz not null default now()
);
create index if not exists campus_pact_commit_party on campus_pact_commit(party, at);

-- The set confirmed together, and per party the conditions that held: [{party, conditions:[{kind,source}]}].
create table if not exists campus_pact_match (
  id uuid primary key default gen_random_uuid(),
  event_key text not null check(event_key ~ '^(deal|listing):[A-Za-z0-9-]{1,80}$'),
  parties jsonb not null check(jsonb_typeof(parties) = 'array'),
  at timestamptz not null default now()
);
create index if not exists campus_pact_match_event on campus_pact_match(event_key, at);

-- Who showed up, a row per change.
create table if not exists campus_pact_attendance (
  id bigint generated always as identity primary key,
  event_key text not null check(event_key ~ '^(deal|listing):[A-Za-z0-9-]{1,80}$'),
  party uuid references campus_pact_party(id) on delete cascade,
  email text check(char_length(email) <= 254),
  showed boolean not null,
  how text not null check(how in ('tick','check_in')),
  by_person uuid references person(id) on delete set null,
  at timestamptz not null default now(),
  check (party is not null or email is not null)
);
create index if not exists campus_pact_attendance_event on campus_pact_attendance(event_key, at);

-- The mail queue. subject: the invite, match, pact or party the message is about. One message per (party, kind, subject).
create table if not exists campus_pact_mail (
  id uuid primary key default gen_random_uuid(),
  party uuid not null references campus_pact_party(id) on delete cascade,
  kind text not null check(kind in ('prove','invite','on','declined','expired')),
  subject uuid not null,
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  claimed_at timestamptz,
  sent_at timestamptz,
  attempts int not null default 0,
  last_error text check(char_length(last_error) <= 200),
  unique (party, kind, subject)
);
create index if not exists campus_pact_mail_waiting on campus_pact_mail(send_after) where sent_at is null;

-- "Don't send me these": no later invitation to this address.
create table if not exists campus_pact_optout (
  email_key text primary key check(char_length(email_key) between 20 and 100),
  at timestamptz not null default now()
);

-- Every change of state, never changed or removed.
create table if not exists campus_pact_log (
  id bigint generated always as identity primary key,
  event_key text not null,
  kind text not null check(char_length(kind) between 1 and 40),
  pact uuid,
  party uuid,
  detail jsonb not null default '{}' check(jsonb_typeof(detail) = 'object'),
  at timestamptz not null default now()
);
create index if not exists campus_pact_log_event on campus_pact_log(event_key, at);

alter table campus_pact_party enable row level security;
alter table campus_pact_invite enable row level security;
alter table campus_pact enable row level security;
alter table campus_pact_commit enable row level security;
alter table campus_pact_match enable row level security;
alter table campus_pact_attendance enable row level security;
alter table campus_pact_mail enable row level security;
alter table campus_pact_optout enable row level security;
alter table campus_pact_log enable row level security;
revoke all on campus_pact_party, campus_pact_invite, campus_pact, campus_pact_commit, campus_pact_match, campus_pact_attendance,
  campus_pact_mail, campus_pact_optout, campus_pact_log from public, anon, authenticated;

commit;
