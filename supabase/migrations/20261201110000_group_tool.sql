-- A group's tools (openspec group-tools-shelf). Additive and safe to run twice.
-- Rollback: drop table group_tool; the Tools page then marks Discord and Google Sheets "Coming soon".
set lock_timeout = '5s';
begin;

-- One row per group and tool (design D1). `secret` is what the tool is reached by and is never shown to a member:
-- 'discord' holds the channel's webhook address and counts failed posts in `setting` ({"failures": n});
-- 'sheet' holds the token of the private roster address (/api/sheet/<token>);
-- 'invite' holds the group's join link as the Tools page made it, so the WhatsApp invite can be copied again.
create table if not exists group_tool (
  org_id uuid not null,
  loop_id uuid not null,
  tool text not null check(tool in ('discord','sheet','invite')),
  setting jsonb not null default '{}',
  secret text not null check(char_length(secret) between 1 and 400),
  connected_by uuid references person(id) on delete set null,
  connected_at timestamptz not null default now(),
  primary key(org_id, loop_id, tool),
  foreign key(org_id, loop_id) references emba_group_address(org_id, loop_id) on delete cascade
);
-- The sheet's address is looked up by its token alone.
create unique index if not exists group_tool_sheet on group_tool(secret) where tool = 'sheet';
alter table group_tool enable row level security;
revoke all on group_tool from public, anon, authenticated;

commit;
reset lock_timeout;
