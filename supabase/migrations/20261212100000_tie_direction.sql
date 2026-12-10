-- Ties with a direction and a source (openspec people-graph, design D17). A level says what a tie lets you expect:
-- 1 know each other by name, 2 would chat at an event, 3 would come because the other is coming. "A follows B" and
-- "B follows A" are two rows. The organizer's marks are a default, kept as a guess; what people say and do overrides it.
-- Nothing can hold dislike: no mark is a blank, never a negative. Additive and safe to run twice.
-- Rollback: drop view tie_level_v, tie_evidence_v; drop table contact_tie_mark; alter table contact_tie drop column carried_at;
--           then re-run the person_tie_v definition from 20261211100000.
set lock_timeout = '5s';
begin;

-- Hand-entered levels only: the organizer's guess, or a member's own word. Everything observed is computed in the views.
create table if not exists contact_tie_mark (
  from_id uuid not null references contact(id) on delete cascade,
  to_id uuid not null references contact(id) on delete cascade,
  source text not null check(source in ('organizer','member')),
  level smallint not null check(level between 1 and 3),
  -- For rows carried over from contact_tie: the mark they came from (v1:know, v1:friends, v1:close).
  basis text check(basis is null or basis ~ '^v1:(know|friends|close)$'),
  by_person uuid references person(id) on delete set null,
  updated_at timestamptz not null default now(),
  primary key (from_id, to_id, source),
  check (from_id <> to_id)
);
create index if not exists contact_tie_mark_to on contact_tie_mark(to_id);
alter table contact_tie_mark enable row level security;
revoke all on contact_tie_mark from public, anon, authenticated;

-- The old undirected marks: each becomes the same guess both ways (Know 1, Friends 2, Close 3). contact_tie is kept as
-- an archive; carried_at stops a second run bringing back a tie cleared since.
alter table contact_tie add column if not exists carried_at timestamptz;
insert into contact_tie_mark (from_id, to_id, source, level, basis, updated_at)
  select x.f, x.t, 'organizer', t.strength, 'v1:' || (array['know','friends','close'])[t.strength], t.updated_at
    from contact_tie t cross join lateral (values (t.a, t.b), (t.b, t.a)) as x(f, t)
   where t.carried_at is null
  on conflict (from_id, to_id, source) do nothing;
update contact_tie set carried_at = now() where carried_at is null;

-- Every piece of evidence about a direction, one row each, none dropped. tier: did > said > guess.
-- Going out together (campus_tie, built nightly, weighted down for big events) says two people know each other, never
-- who follows whom: two events give 1, about three small ones (weight 0.75, KNOWN_TIE in lib/campus/agent.ts) give 2.
-- The "I'm in if" branches (named, came with, went without, accepted) are added by that change with the same columns.
create or replace view tie_evidence_v as
  select from_id, to_id, case source when 'organizer' then 'guess' else 'said' end::text as tier, source::text as kind,
         level, null::int as n, updated_at as last_at
    from contact_tie_mark
  union all
  select x.f, x.t, 'did', 'coattend', case when t.weight >= 0.75 then 2 else 1 end::smallint, t.events, t.last_at
    from campus_tie t
    join contact ca on ca.person_id::text = t.a
    join contact cb on cb.person_id::text = t.b
    cross join lateral (values (ca.id, cb.id), (cb.id, ca.id)) as x(f, t)
   where t.a_person and t.b_person and t.events >= 2 and t.weight >= 0.3;

-- The level each direction stands at. What people did with each other (a pact kept) wins; then what they said; then
-- the organizer's guess, which going out together can only raise, never lower (it cannot see who follows whom).
create or replace view tie_level_v as
  with e as (
    select from_id, to_id,
           max(level) filter (where tier = 'did' and kind <> 'coattend') as did,
           max(level) filter (where tier = 'said') as said,
           max(level) filter (where kind = 'organizer') as guess,
           max(level) filter (where kind = 'coattend') as seen,
           max(n) filter (where kind = 'coattend') as seen_n,
           max(last_at) as last_at
      from tie_evidence_v group by from_id, to_id)
  select from_id, to_id,
         coalesce(did, said, greatest(guess, seen))::smallint as level,
         case when did is not null or (said is null and seen >= coalesce(guess, 0)) then 'did'
              when said is not null then 'said' else 'guess' end::text as tier,
         guess, seen, seen_n, last_at
    from e;

-- Kept for older readers, same columns: "stated" is now the stronger of the organizer's two directions.
create or replace view person_tie_v as
  with stated as (
    select least(from_id, to_id) as a, greatest(from_id, to_id) as b, max(level) as strength, max(updated_at) as updated_at
      from contact_tie_mark where source = 'organizer' group by 1, 2),
  observed as (
    select least(ca.id, cb.id) as a, greatest(ca.id, cb.id) as b, t.events, t.weight, t.last_at
      from campus_tie t join contact ca on ca.person_id::text = t.a join contact cb on cb.person_id::text = t.b
     where t.a_person and t.b_person)
  select coalesce(s.a, o.a) as a, coalesce(s.b, o.b) as b, s.strength as stated, o.events as observed_events,
         o.weight as observed_weight, greatest(s.updated_at, o.last_at) as last_at
    from stated s full join observed o on o.a = s.a and o.b = s.b;

commit;
