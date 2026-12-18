-- tool-nat (openspec/changes/tool-nat): the Campaign kit. A group's brand kit, its campaigns, and each campaign's posts.
-- Adds only: localhost and production share this database.
set lock_timeout='5s';

-- D7: one brand kit a group. The logo is the group's own picture; the colours, the line under the name and the voice are here.
create table if not exists emba_team_brand_kit (
 org_id uuid not null,
 loop_id uuid not null,
 sub text not null default '' check(char_length(sub)<=60),
 accent text not null check(accent ~ '^#[0-9A-Fa-f]{6}$'),
 deep text not null check(deep ~ '^#[0-9A-Fa-f]{6}$'),
 dark text not null check(dark ~ '^#[0-9A-Fa-f]{6}$'),
 amber text not null check(amber ~ '^#[0-9A-Fa-f]{6}$'),
 paper text not null check(paper ~ '^#[0-9A-Fa-f]{6}$'),
 ink text not null check(ink ~ '^#[0-9A-Fa-f]{6}$'),
 -- The voice in one line, and the words the copy checks warn about.
 voice text not null default '' check(char_length(voice)<=200),
 avoid text[] not null default '{}' check(cardinality(avoid)<=40),
 updated_by uuid references person(id) on delete set null,
 updated_at timestamptz not null default clock_timestamp(),
 primary key(org_id,loop_id),
 foreign key(org_id,loop_id) references emba_group_address(org_id,loop_id) on delete cascade
);

create table if not exists emba_team_campaign (
 id uuid primary key default gen_random_uuid(),
 org_id uuid not null,
 loop_id uuid not null,
 title text not null check(char_length(title) between 1 and 200),
 -- The recipe it was made from (lib/kit/recipes.ts), or 'imported' for a LaunchBrief campaign brought in.
 kind text not null check(kind in ('speaker','event','nodate','imported')),
 event_id uuid references emba_team_event(id) on delete set null,
 created_by uuid references person(id) on delete set null,
 created_at timestamptz not null default clock_timestamp(),
 archived_at timestamptz,
 foreign key(org_id,loop_id) references emba_group_address(org_id,loop_id) on delete cascade
);
create index if not exists emba_team_campaign_group on emba_team_campaign(org_id,loop_id,created_at desc) where archived_at is null;

-- One post: a locked layout, its lines, the sizes it is drawn at, the day it goes out, a caption per channel and a state.
-- D5: draft until a person marks it ready, posted only when a person says so; asset is a card for the room.
create table if not exists emba_team_campaign_post (
 id uuid primary key default gen_random_uuid(),
 campaign_id uuid not null references emba_team_campaign(id) on delete cascade,
 position integer not null check(position between 0 and 200),
 key text not null check(char_length(key) between 1 and 80),
 title text not null check(char_length(title) between 1 and 200),
 post_day date,
 post_time text check(post_time ~ '^\d{1,2}:\d{2} (AM|PM)$'),
 layout text not null check(layout in ('event','savedate','message','series','statement')),
 lines jsonb not null default '{}',
 by_size jsonb not null default '{}',
 sizes text[] not null check(cardinality(sizes) between 1 and 4),
 channels text[] not null default '{}' check(cardinality(channels)<=8),
 captions jsonb not null default '{}',
 state text not null default 'draft' check(state in ('draft','ready','posted','asset')),
 needs text[] not null default '{}',
 updated_at timestamptz not null default clock_timestamp(),
 unique(campaign_id,key)
);
create index if not exists emba_team_campaign_post_kit on emba_team_campaign_post(campaign_id,position);

alter table emba_team_brand_kit enable row level security;
alter table emba_team_campaign enable row level security;
alter table emba_team_campaign_post enable row level security;
revoke all on emba_team_brand_kit,emba_team_campaign,emba_team_campaign_post from public,anon,authenticated;

reset lock_timeout;
