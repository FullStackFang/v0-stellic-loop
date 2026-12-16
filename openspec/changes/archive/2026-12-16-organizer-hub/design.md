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

**D5. Key tool from the headache answer.** The setup step "Tools" asks one question with a fixed list (chasing replies → Get a headcount; votes → Get a vote; signatures → Collect signatures; marketing → Monthly outreach; something else → Get a headcount). Jobs not built yet map to Get a headcount until their change lands. The headache answer is what is stored per group (`emba_team_key_tool`), so a job built later takes its place with no data change.

**D6. Landing.** After sign-in, a person who is owner or organizer of any group goes to the Home of the group they last opened as organizer, else their first. Everyone else is unchanged. A `next` address in the sign-in link still wins.

**D7. Asks log to their own table.** Asks write `emba_ask_event (id, org_id, loop_id, ask_id, type, person_id, source, at)` with types `ask.created`, `ask.answered`, `ask.reminded`, `ask.lapsed`, `ask.closed`, `ask.met`, a source (`site | link | assistant | email | whatsapp | loopd`) and ids only (an answer also carries its option numbers). No free text goes in the log. Rows are inserted only: a trigger refuses update and delete, and only server code reads them. Not the team change sequence (`emba_team_change`): `whatsNew` shows that sequence to every member with who acted, so an answer there would name who answered a counts-only ask, and an answer does not take the team lock the sequence needs. Not the board-era `event` table either: it is keyed to boards and proposals.

**D8. The approved page (2026-12-16, `public/demo/mockups-organizer-hub-b6.html`, checked against app.esai.ai).** Inside the frame, top to bottom: a greeting ("Good morning, Gladys.") with one line naming the open asks and the worst bottleneck; the four numbers as one strip, each with its tool picture; Open now; Needs you; Tools showing the key tool (dark, the one dark card on the page) and two more jobs in one row, then an All tools pill. The Tools section's page lists every job in labelled sections (Get answers, Paperwork and money, Reach people, Not here yet) under filter chips, a job not built shown with a Soon badge and not pressable, then the connector tiles as today. Contrast is spent in one place: section labels are tinted pills, one strong pill per area, cards lifted on a light page. The guided flow has a close pill and shows Enter on its Next pill. The one sidebar B6 is drawn in is its own change; this change keeps the present frame.

**D9. One set of tool pictures.** The A1 set of `public/demo/mockups-organizer-icons.html` becomes one component: a paper object on a tinted tile, one part in the tile's colour deepened, one part filled, a print grain, drawn as SVG. Headcount is a ticket; Find a time a painted calendar; vote a ballot in a box; signatures a sealed document; outreach a postmarked envelope; check-in a lanyard badge; the assistant a bubble with a spark; and, for jobs not drawn yet, dues, book a place, chip in and suggest a tool. All are kept, used or not.

**D10. Built narrower than the spec, for now.** Get a headcount asks what, when it closes and at least how many; "who" is everyone the ask reaches today, because an ask put to chosen members needs a change to who an ask is put to across asks, reminders and links (`putTo` in team-asks.ts, reach-send.ts), a change of its own. "Needs a host" is in the bottleneck function and tested, but no ask needs a host yet, so it never shows until a job asks for one. The next job after a headcount, Check people in, is not built: its line shows with a Coming soon pill until it is. Logging is done by database triggers on the ask, answer, change-log and message rows, so every path writes the same events in the same transaction.

## Risks / Trade-offs

- [Organizers in many groups land somewhere they did not expect] → last-opened group, and the group switcher on every Home.
- [Jobs not yet built appear as key tool] → mapped to Get a headcount until built (D5); no "coming soon" job is pinned.
- [Shared database] → the migration only adds columns and a table; nothing renamed or dropped.

## Migration Plan

One migration: `emba_ask.min_count int null` and `emba_ask.job text null`, `emba_team_key_tool (org_id, loop_id, headache, chosen_by, chosen_at)`, and the insert-only `emba_ask_event` table (D7). Pages check the columns exist and fall back to today's Home when absent (as organizer-home does with "Quiet without the new tables"). Rollback: stop reading the columns.

## Open Questions

- Which headache list wording does the founder want? Draft above, settled in the mockup.
