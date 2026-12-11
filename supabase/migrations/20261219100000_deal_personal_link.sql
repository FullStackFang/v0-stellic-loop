-- Personal links on a deal, and what a pick is (openspec deal-people-from-the-class, design D2, D6).
-- A classmate's own link to a deal is the only way a phone becomes them; this keeps who was sent one and when they
-- opened it. A pick keeps, from the moment it is made, whether it is an invitation (the sender was in) or a condition
-- (a Maybe), and whether it names its sender (made from a personal link). Additive and safe to run twice.
-- Rollback: drop table deal_personal_link; alter table campus_pact drop column kind, drop column named;

create table if not exists deal_personal_link (
  slug text not null check(slug ~ '^[a-z0-9-]{1,80}$'),
  contact_id uuid not null references contact(id) on delete cascade,
  sent_at timestamptz not null default now(),
  opened_at timestamptz,
  primary key (slug, contact_id)
);
alter table deal_personal_link enable row level security;
revoke all on deal_personal_link from public, anon, authenticated;

alter table campus_pact add column if not exists kind text not null default 'condition' check (kind in ('condition','invite'));
alter table campus_pact add column if not exists named boolean not null default false;
