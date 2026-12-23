-- Loopd Find: its own sources and events (openspec loopd-find, design D1 to D4). Additive and safe to run twice.
-- Undo: drop table if exists find_event_source, find_event, find_source;

-- A published event feed the admin added. `city` is an id in lib/find/cities.ts; only New York has a borough. `audience`
-- is 'public' or a school's slug. `terms_note` says what its site allows; `public_ok_at` is when it agreed in writing to
-- public use. `gap_hours` is the least time between reads when the source states one. `local_as_utc`
-- marks a source that stamps New York times as UTC.
create table if not exists find_source (
  id uuid primary key default gen_random_uuid(),
  name text not null check(length(btrim(name)) between 1 and 80),
  kind text not null check(kind in ('ics','parks','tribe','localist','luma','campusgroups')),
  url text not null unique check(url ~ '^https://\S+$' and length(url) <= 2000),
  city text not null check(city ~ '^[a-z-]{2,40}$'),
  audience text not null default 'public' check(audience ~ '^[a-z0-9-]{1,64}$'),
  tier text not null check(tier in ('city','institution','organization')),
  borough text check(borough in ('Manhattan','Brooklyn','Queens','Bronx','Staten Island')),
  weight smallint not null default 0 check(weight between -3 and 3),
  is_on boolean not null default true,
  gap_hours smallint check(gap_hours between 1 and 168),
  local_as_utc boolean not null default false,
  terms_note text not null check(length(btrim(terms_note)) between 1 and 1000),
  public_ok_at timestamptz,
  last_read_at timestamptz,
  last_ok boolean,
  last_result text,
  created_at timestamptz not null default now(),
  check((city = 'new-york') = (borough is not null))
);

-- One event, whatever number of sources list it. `gone_at`: it left its sources before it started.
create table if not exists find_event (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  city text not null,
  starts_at timestamptz not null,
  ends_at timestamptz,
  all_day boolean not null default false,
  place text,
  address text,
  lat double precision,
  lon double precision,
  borough text,
  neighbourhood text,
  about text,
  host_name text,
  url text,
  picture_url text,
  picture_photo boolean,
  origin text not null default 'source' check(origin in ('source','member')),
  added_by uuid references person(id) on delete set null,
  approved_at timestamptz,
  hidden_at timestamptz,
  starred_at timestamptz,
  cancelled_at timestamptz,
  gone_at timestamptz,
  first_seen_at timestamptz not null default now(),
  last_seen_at timestamptz not null default now()
);
create index if not exists find_event_starts on find_event(city, starts_at);
create index if not exists find_event_added_by on find_event(added_by) where added_by is not null;

-- Which source lists the event, under which id of its own.
create table if not exists find_event_source (
  source_id uuid not null references find_source(id) on delete cascade,
  item_id text not null,
  event_id uuid not null references find_event(id) on delete cascade,
  url text,
  primary key(source_id, item_id)
);
create index if not exists find_event_source_event on find_event_source(event_id);

alter table find_source enable row level security;
alter table find_event enable row level security;
alter table find_event_source enable row level security;
revoke all on find_source, find_event, find_event_source from public, anon, authenticated;
