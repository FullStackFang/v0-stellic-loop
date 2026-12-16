## Context

Home (`app/groups/[namespace]/home`, `lib/home/home.ts`) has four numbers, Needs you, What members want, five setup steps and the week's note. The shelf (`lib/tools/shelf.ts`) lists connector tiles. Asks (`lib/emba/team-asks.ts`, spec group-asks) already have kinds `one | many | dates | text | done`, a reveal setting, closing times, a reminder naming nobody, and per-person links through reach (`reach-send.ts`, `reach-link.ts`). The event log (spec event-log) is written by boards and plans, not by asks.

## Goals / Non-Goals

**Goals:** one hub every later tool plugs into; one row shape for any open ask; the log running from day one so no answer from a pilot is lost.

**Non-Goals:** new tools beyond Get a headcount; conditions on asks (tool-members); research flags (club-field-study); a new dashboard, sidebar or stack. The approved look in `app/groups/groups.css` and the campus look are used as they are.

## Decisions

**D1. A job is an entry, not a page.** A job is `{key, name, line, questions[], build(answers) → ask input}` in a `JOBS` list next to `SHELF`. The guided flow is one shared component that walks the questions one per screen, then shows the finished ask with one Create pill. Adding a job is adding an entry, as adding a tile is today. Alternative: a page per tool, rejected as five copies of the same flow.

**D2. Open now reads asks, nothing else.** Every job creates an ask, so Open now is one query over the group's open asks. Events and dues stay in Needs you. Alternative: a feed of everything, rejected (one meaning per surface).

**D3. One bottleneck, by fixed order.** For an open ask the line is the first that holds of: needs a host and has none → "Needs a host"; has a threshold not reached → "N short of T"; maybes lapse within 24 hours → "N maybes lapse tomorrow"; anyone not answered → "Waiting on N people"; else "Ready". Pure function, tested per case. Counts only, never names.

**D4. Threshold is a column on the ask.** `min_count` nullable. Met = answered yes count ≥ min_count. tool-members later replaces "yes count" with the drop-and-repeat count when conditions arrive; the bottleneck function takes the count as input so that swap does not touch it.

**D5. Key tool from the headache answer.** The setup step "Tools" asks one question with a fixed list (chasing replies → Get a headcount; votes → Get a vote; signatures → Collect signatures; marketing → Monthly outreach; something else → Get a headcount). Jobs not built yet map to Get a headcount until their change lands. Stored per group.

**D6. Landing.** After sign-in, a person who is owner or organizer of any group goes to the Home of the group they last opened as organizer, else their first. Everyone else is unchanged. A `next` address in the sign-in link still wins.

**D7. Log through the existing writer.** Asks call the event-log writer with types `ask.created`, `ask.answered`, `ask.reminded`, `ask.lapsed`, `ask.closed`, `ask.met`, a source (`site | link | assistant | email`) and ids only. No free text goes in the log.

## Risks / Trade-offs

- [Organizers in many groups land somewhere they did not expect] → last-opened group, and the group switcher on every Home.
- [Jobs not yet built appear as key tool] → mapped to Get a headcount until built (D5); no "coming soon" job is pinned.
- [Shared database] → the migration only adds columns and a table; nothing renamed or dropped.

## Migration Plan

One migration: `emba_team_ask.min_count int null`, `emba_team_key_tool (org_id, loop_id, job, chosen_at)`, ask event types. Pages check the columns exist and fall back to today's Home when absent (as organizer-home does with "Quiet without the new tables"). Rollback: stop reading the columns.

## Open Questions

- Which headache list wording does the founder want? Draft above, settled in the mockup.
