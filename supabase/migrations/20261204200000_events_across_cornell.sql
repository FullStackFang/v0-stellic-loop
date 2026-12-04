-- Events across Cornell (openspec events-across-cornell). Additive and safe to run twice. Needs 20261124090000_campus_ext.sql.
-- Rollback: update campus set family=null;  (the new tables and columns can stay; nothing reads them while the reader is off)
set lock_timeout = '5s';
begin;

-- D1. Campuses in one family share one week of events. Weill Cornell is placed by nobody's email, like Cornell Tech.
alter table campus add column if not exists family text check(family is null or family ~ '^[a-z0-9-]{1,40}$');
insert into campus(slug,name,tz,domains) values ('weill-cornell','Weill Cornell','America/New_York','{}') on conflict (slug) do nothing;
update campus set family='cornell' where slug in ('cornell','cornell-tech','weill-cornell') and family is null;

-- D3. The model's reading of a feed event, one per event, read again when the text it read changes.
create table if not exists campus_listing_reading (
  listing_id uuid primary key references campus_listing(id) on delete cascade,
  text_hash text not null check(char_length(text_hash) = 64),
  kind text check(kind is null or kind in ('social','sport','talk','career','arts','food','meeting','other')),
  tags text[] not null default '{}' check(cardinality(tags) <= 3),
  open boolean not null,
  open_conf real not null check(open_conf between 0 and 1),
  open_why text check(char_length(open_why) <= 300),
  place_id uuid references campus_place(id) on delete set null,
  place_conf real check(place_conf is null or place_conf between 0 and 1),
  place_why text check(char_length(place_why) <= 300),
  -- 'rules' for the fixed check that asks no model.
  model text not null check(char_length(model) between 1 and 100),
  read_at timestamptz not null default now()
);

-- D11. A room read on a logged-in CampusGroups page. The first match wins; text that matched no place waits for the founder.
alter table campus_listing add column if not exists place_seen_id uuid references campus_place(id) on delete set null;
alter table campus_listing add column if not exists place_seen_at timestamptz;
alter table campus_listing add column if not exists place_seen_by uuid references person(id) on delete set null;
alter table campus_listing add column if not exists place_seen_text text check(char_length(place_seen_text) <= 300);

-- D5. An event's want: one per event, on the event's own listing.
alter table campus_intent add column if not exists from_listing uuid references campus_listing(id) on delete cascade;
create unique index if not exists campus_intent_from_listing on campus_intent(from_listing) where from_listing is not null;

-- D7. "Not for me": an event left out of a person's picks for good.
create table if not exists campus_pick_hidden (
  person_id uuid not null references person(id) on delete cascade,
  listing_id uuid not null references campus_listing(id) on delete cascade,
  at timestamptz not null default now(),
  primary key (person_id, listing_id)
);

-- D12. A rule match shown in the panel, and whether it was pressed. Nothing about the rule itself.
create table if not exists campus_rule_match (
  person_id uuid not null references person(id) on delete cascade,
  listing_id uuid not null references campus_listing(id) on delete cascade,
  at timestamptz not null default now(),
  tapped_at timestamptz,
  primary key (person_id, listing_id)
);

alter table campus_listing_reading enable row level security;
alter table campus_pick_hidden enable row level security;
alter table campus_rule_match enable row level security;
revoke all on campus_listing_reading, campus_pick_hidden, campus_rule_match from public, anon, authenticated;

commit;
reset lock_timeout;
