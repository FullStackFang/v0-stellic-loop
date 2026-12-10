## Context

What exists today (December 2026):

- **Accounts.** `person` (id, name; phone from the old board), `emba_identity` (a sign-in → person), `campus_person` (person → campus). No email is stored on a person; the verified email comes from the sign-in on each visit (`campusViewer().verifiedEmail`).
- **Groups.** `emba_organization` + `emba_loop` (nested by `path`, any size) with `emba_membership` and `emba_role` (owner / organizer / member / follower). Membership needs a person who said yes (invitation or join). `campus_group_listing` gives a listed group one line (`about`, ≤120) and words. `emba_team_brief` is a versioned free-text brief for a team.
- **Going out.** `campus_intent` (a want, optionally owned by a group via `org_id, loop_id`) → `campus_intent_plan` (a listing with a time and place, `cost_cents`, `on_at` / `lapsed_at`) → `campus_outing` / `campus_outing_member` (who went, `checked_in_at`). `campus_attendance` adds events seen on Luma, Posh, Eventbrite and CampusGroups.
- **Observed ties.** `campus_tie(a, b, a_person, b_person, events, weight, last_at)`, rebuilt nightly from the rows above; ends are person ids or hashed guest codes. `lib/campus/suggest-groups.ts` finds sets in it.
- **Thresholds.** Go with N on `campus_intent_member.min_people` (+ `max_cents`); deal steps in code (`lib/deal/pledge.ts`, `deal_pledge` by email); the old board's `proposal` / `response`; and `openspec/changes/im-in-if` (in progress, another session) with `campus_pact_party(person_id | email)` and person-to-person conditions.
- **Draft.** `/c/admin/directory` with `directory_person` / `directory_tie`, built 2026-12-10, migration not run, not committed.

Constraint: localhost and production share one database; the founder runs every migration by hand.

## Goals / Non-Goals

**Goals:**
- Every human Loopd knows of has exactly one row to hang facts on, whether or not they have an account.
- Groups are the unit: any person can be placed in any group by the admin, and every group carries a profile an agent can act on without guessing.
- One read gives an agent a person or a group with everything relevant, already joined, with each fact labelled by where it came from.
- Ship the EMBA NYC 2027 class (60 people) as the first cohort, editable by the founder on `/c/admin/directory`.

**Non-Goals:**
- No matching or recommendation algorithm in this change; it builds what they read.
- No change to how Go with N, deals or pacts settle. `open_condition_v` only reads them.
- No member-facing UI. Organizers editing their own group's stated profile is a later change.
- No LLM summarising. Derived fields are plain SQL over real rows.

## Decisions

### D1. `contact`: one row per email, linked to an account when proven

```
contact(id uuid pk, email text unique (lower, ≤120), person_id uuid null → person unique,
        name, preferred, employer, title, location, cohort text null,
        pull smallint 0..3 default 0, note text ≤1000 default '',
        source text in ('directory','pledge','invite','sign_in'), created_at, linked_at null)
```

- Keyed by a uuid, not the email, so a person who changes address keeps their ties. The email stays unique.
- `person_id` is set only from a **verified** sign-in email (`emba_identity` path), never from a typed one: anyone can type an address.
- `pull` and `note` are the admin's judgement (from the draft): 0 not sure, 1 quiet, 2 joins in, 3 pulls people in.
- `cohort` is a plain slug (`emba-nyc-2027`) with labels in code, as the draft did. A cohort is not a group: it is where the list came from. The admin may also make an `emba_loop` for the class and place everyone in it (D3).

*Alternative:* add email to `person`. Rejected: `person` requires an account (and a phone, from the board era), and most directory people have neither.

### D2. Ties: stated table + observed table, one view

```
contact_tie(a uuid → contact, b uuid → contact, a < b, strength 1..3, updated_at)   -- stated by the admin
person_tie_v(a_contact, b_contact, stated smallint null, observed_events int null, observed_weight real null, last_at)
```

`person_tie_v` joins `contact_tie` with `campus_tie` through `contact.person_id` (person ends only; guest codes stay out until a guest becomes a contact). Agents read the view; nobody writes `campus_tie` but the nightly rebuild.

*Alternative:* one `tie` table with a `source` column that the nightly job also writes. Rejected: the nightly job deletes and rebuilds `campus_tie`; mixing the admin's hand marks into it risks wiping them.

### D3. `group_contact`: the admin's placement, apart from membership

```
group_contact(org_id, loop_id → emba_loop, contact_id → contact, role text in ('member','lead'), placed_by person, placed_at,
              primary key(org_id, loop_id, contact_id))
```

- Placement is a fact for agents ("these 8 are the Thursday running crew"). It grants nothing: no access to the group, no messages, nothing shown to the placed person.
- Real membership (`emba_membership` / `emba_role`) keeps needing the person's yes. When a placed contact gets an account, agents may *suggest* they join; they are never added.
- Agents read one roster per group: members (consented) ∪ placed contacts, each labelled.

*Alternative:* auto-add placed contacts as members on sign-in. Rejected: puts people in groups they never agreed to.

### D4. `group_profile`: specific fields, each stated or derived

One row per group. Stated fields are typed by the admin now (organizers later); derived fields are recomputed nightly and on demand.

| Field | Kind | Shape | Derived from |
|---|---|---|---|
| `job` | stated | one line, ≤160: the job to be done ("decompress after class Friday", "train for the half marathon") | — |
| `does` | stated | words[] (≤8): what they do (drinks, run, dinner, study, climb) | suggested from listing/tag words |
| `cadence` | both | `weekly` / `biweekly` / `monthly` / `termly` / `adhoc` | median gap between the group's outings that happened (≥3 outings) |
| `usual_size` | both | int range (low, high) | 25th–75th percentile of checked-in counts |
| `usual_when` | both | `{dow: 0..6, start: 'HH:MM'}[]` (≤3) | most common local weekday + hour of its outings |
| `usual_places` | derived | place ids (≤3) | most used `campus_place` of its plans |
| `budget_cents` | both | int per person | median `cost_cents` of plans that went on |
| `decides` | stated | `lead_picks` / `poll` / `first_to_n` / `whoever_shows` | — |
| `threshold` | both | int: how many it takes before it is on | median `min_people` of its wants; for deals, the first step |
| `leads` | derived | contact ids (≤3) | who starts its wants/plans most, plus `group_contact.role='lead'` |
| `health` | derived | `{last_on: date, on_rate: 0..1, show_rate: 0..1}` | plans on ÷ plans made; checked in ÷ said yes, last 120 days |

Storage: `group_profile(org_id, loop_id pk, stated jsonb, derived jsonb, derived_at, edited_by, edited_at)`, with a CHECK on stated keys and a zod schema in `lib/people/group-profile.ts` as the one source of shape. A stated value wins over a derived one for the same field; both are returned so an agent can see a disagreement ("says weekly, has met twice since September").

*Alternative:* one column per field. Rejected for now: the field list will move as agents are tried; jsonb + zod keeps the migration count down while the shape is validated in one place. Revisit once the fields settle.

*Alternative:* extend `emba_team_brief`. Rejected: that is free text for members; agents need typed fields.

### D5. `agentContext`: one server-side read

`lib/people/context.ts`:

- `personContext(q, contactId)` → contact (name, job, town, cohort, pull), groups (consented + placed, with role), ties (top 15 from `person_tie_v`, stated and observed), interests (`campus_person_interest` when linked), recent going-out (last 10 outings / attendance), open conditions (D6).
- `groupContext(q, orgId, loopId)` → profile (stated + derived), roster (labelled), internal ties density and the strongest pairs, recent plans (last 10: when, where, cost, how many, on or lapsed), sub-groups and parent.
- Both return plain JSON with every fact carrying `source: 'stated' | 'observed' | 'derived' | 'member'` and, for derived, the count it rests on. Bounded sizes, so a context fits in a prompt.

Audience is enforced at the edge, not in the read: these functions are called only by server jobs and admin pages. A member assistant (MCP) gets a separate, narrower read later that leaves out `pull`, `note`, stated ties and placements.

### D6. `open_condition_v`: conditions in one shape, read-only

```
open_condition_v(plan_key text, contact_id uuid, kind text in ('at_least','needs','at_most_cents'), n int null, other_contact uuid null, source text in ('go_with','deal','pact'))
```

Built as a union over `campus_intent_member` (`at_least` = `min_people`, `at_most_cents` = `max_cents`), the deal steps of `lib/deal` (one `at_least` per pledger at the first step) and, when `campus_pact` exists, its pending pacts (`needs`). The pact arm is created by a later migration that checks `to_regclass('campus_pact')`, so this change does not wait on `im-in-if` and does not touch its tables.

### D7. Reshape the draft directory page

`/c/admin/directory` keeps its look (list | person card, pull pills, note, Know / Friends / Close) and gains, on the person card, **Groups** (pills of their groups; a pill to place them in another) and, on a group view (`?group=`), the roster with a place / remove control and the stated profile form. `lib/directory/` moves to `lib/people/`. The draft migration had already run with empty tables; the new migration moves any rows and drops the draft tables.

### D8. Linking on sign-in

When a signed-in viewer's verified email matches an unlinked `contact`, `contact.person_id` is set and `linked_at` stamped, once, inside the existing viewer path (`lib/campus/session.ts`). A second account proving the same email does not steal the link. Every signed-in person with a verified email gets a contact (`source = 'sign_in'`), so research rows cover people outside any class list.

## Built for the field tests (I-Corps, spring 2026 pilot)

The application promises data no one else has: each person's conditions, whether they were met, who showed up and who came back, including for groups that never formed. Everything below is keyed by **contact** (so the deal page's typed emails count) and by **plan key**, so one person's whole history and one group's whole history can be read back without joining five systems. Cost now is small; adding it after the pilot would lose the spring's data.

### D9. Plan keys

Every plan anywhere is named by one text key: `plan:<campus_intent_plan.id>`, `deal:<slug>`, `listing:<campus_listing.id>`, `pact:<event_key>`. Research tables use it; a plan's group, when it has one, is resolved from the plan (a want's `org_id, loop_id`, or a deal's group in code).

### D10. `stated_condition`: the words, the parse, the correction (test 1)

```
stated_condition(id, contact_id, plan_key null, words text ≤500, terms jsonb, parsed_by text,
                 shown_at, answer in ('confirmed','corrected','dropped') null, corrected jsonb null, answered_at null)
```

- `words` is what the person said, as typed or spoken ("if at least five go, under $20, and Maya's going").
- `terms` is the agent's parse in one shape: `[{kind:'at_least',n:5},{kind:'at_most_cents',n:2000},{kind:'needs',contact:'…'},{kind:'time',from:'18:00',to:'21:00',dow:[5]}]`. Four kinds: people count, a named person, price, time.
- `parsed_by` names the parser and version (`rule-v1`, `claude-sonnet-5-5`) so correction rates compare parsers.
- When the person confirms or corrects, the answer and the corrected terms are stored; the correction rate per kind is a diff of `terms` and `corrected`. Nothing is overwritten.
- The live mechanisms (Go with N, deal, pact) keep holding the condition that settles; this row is the record of how it was said and understood.

### D11. `assignment`: one registry of random arms (tests 4 and 5)

```
assignment(experiment text, unit_key text, arm text, stratum text null, assigned_at, seed text,
           primary key(experiment, unit_key))
```

- `experiment` names the test (`threshold-v1`, `invite-names-v1`, `fee-at-signup-v1`); `unit_key` is a plan key or an invitation id; `stratum` is the group, so events are randomised **within each club** as the application says.
- `assign(experiment, unit, arms, stratum)` draws once and returns the stored arm on every later call, so an arm never changes after anyone saw it.
- Existing arms are read in, not moved: `assignment_v` = this table ∪ `campus_intent.arm` (as `threshold-v0`) ∪ pact wording when `im-in-if` lands.

### D12. `turnout_forecast`: frozen before the event (test 3)

```
turnout_forecast(plan_key, method in ('rsvp','conditions','model'), predicted int, inputs jsonb, made_at,
                 primary key(plan_key, method))
```

- The nightly job (and an hourly pass on event days) freezes, for every plan starting in the next 24 hours, the plain RSVP count (`rsvp`: "I can" answers / I'm in pledges) and the count whose conditions hold (`conditions`). A row is written once and never updated, so the forecast cannot be fitted to the result.
- `actual` comes from attendance (D13); forecast error is `predicted − actual` per method.

### D13. `attendance_v`: who showed, one shape

A view over every check-in Loopd has: `campus_outing_member.checked_in_at`, `campus_attendance.checked_in_at`, the organizer ticks of `im-in-if` once its table exists, and a new `deal_checkin(slug, email, at)` for the deal page (QR at the door or the organizer's tap, the method the application says must be settled before the first event). Each row: plan key, contact, at, how (`qr`, `tap`, `self`).

### D14. Outcomes on the group profile

`health` (D4) gains the three numbers the application reports, per group, last 120 days, each with its count:

- **formation rate**: plans that went on ÷ plans made, counting the ones that lapsed;
- **attendance per interested person**: check-ins ÷ everyone who showed interest, across formed and unformed plans;
- **second-meeting rate**: share of the group's first meetings followed by another with at least half the same people within 30 days; and per person, came back (went again within 30 days).

### D15. One research export

`researchRows()` in `lib/people/research.ts` (a query, not a view): one row per contact × plan: group, experiment arms, RSVP answer, stated conditions (words, parsed, corrected), whether each condition held at decision time, whether the plan formed, forecasts, showed, came back. The admin downloads it as CSV from `/c/admin/directory?tab=research`. Contacts are exported by contact id, never by email or name.

### Field test → data

| Test | Reads |
|---|---|
| 1 Did the agent get it right? | `stated_condition` (words, terms, corrected, parsed_by) |
| 2 Will a buyer pay? | nothing here (sales) |
| 3 Do conditions beat RSVPs? | `turnout_forecast` vs `attendance_v` |
| 4 Threshold help or hurt? | `assignment_v` (threshold, stratum = club) + formation, attendance per interested person, second meeting (D14) |
| 5 Whose commitment moves others? | `assignment_v` (invite wording) + commit rate from `campus_plan_step` / pacts |

### D16. Photos, LinkedIn, and what the page shows

- `contact.linkedin` holds one profile address in the spelling `profileOf` writes, unique across contacts. The admin pastes it, one at a time or many lines at once (a line = the address plus the person's email or a name only one classmate has; unmatched lines come back). Nothing is read from LinkedIn and nothing is scraped: LinkedIn forbids it, and searching classmates' names would send their details to an outside service. A classmate who gave a profile at sign-in (`campus_linkedin`) has it copied over once by the migration.
- `contact_photo` holds one small square JPEG per contact (`source` directory or own). `scripts/people-import.mjs` reads a directory PDF in the Cornell EMBA layout, gives each headshot to the person whose email sits nearest it (left out when two are within 1.3×), and writes SQL kept outside the repo. A re-run updates directory photos and never replaces one the person chose.
- The admin page shows face, name, email and LinkedIn. Employer, title and town stay on `contact` and in `personContext` for agents to match on: anything an agent could use to match is kept even when the page hides it. Someone without a photo shows the animal they would have until they pick one.
- The photo is the admin's alone (served only to the admin) until the person chooses it as their face in the picker: that choice is a student-facing change and waits for a mockup.

### D17. Ties have a direction and a source; behaviour overrides the guess

- A level says what to expect from one person toward another: 1 knows them by name, 2 would chat at an event, 3 would come because they are coming. "A comes for B" and "B comes for A" are separate rows. Nothing can hold dislike: no mark is a blank.
- `contact_tie_mark` holds hand-entered levels only: the organizer's (`organizer`, a guess) and a member's own (`member`, said). `tie_evidence_v` lists every piece of evidence; `tie_level_v` resolves each direction: a pact kept (did) > what they said > the organizer's guess, which going out together (`campus_tie`: 2 events give 1, weight 0.75 gives 2) can raise but never lower, since it cannot see who follows whom. The founder: the guess "is just a default state, and a source of information" — it is never deleted, and agents see it beside what overrode it.
- One press sets both directions; at "Comes for" a second row says Each other / A comes for B / B comes for A (the other way is then 2). A row shows "Out together N×" when there is evidence.
- Agents get `tieTable(ids)`: one row per direction among the given people (an event's invitees, a group's roster, a person and their ties), strongest and most trusted first, capped. `personContext` and `groupContext` use it; the group read adds who the most people would come for.
- Old `contact_tie` marks carry over both ways as guesses (Know 1, Friends 2, Close 3) once; the table stays as an archive. `person_tie_v` keeps its columns for old readers.
- Later: the "I'm in if" change adds its branches to `tie_evidence_v` (named, came with, went without, accepted), which needs the named person's contact kept on the pact; an event read; the organizer's map (mockup first).

### D18. The organizer's tie map

- A Tie map tab in /c/admin/directory, picked as A “Paper, press” from public/demo/mockups-tie-map.html. One canvas: every classmate is their animal on an ink blot (lib/campus/ink-blot.ts), bigger when more people would come for them. The directory photo is not drawn on the map (real photos made it hard to read); it shows on the Picked card, with the animal over its corner.
- `tieMap(cohort)` (lib/people/tie-map.ts) reads people, every direction from `tie_level_v`, groups and deal pledges, and places everyone on the server with a seeded force step (`placeMap`), so the same class and ties always come out the same. Groups with one classmate, or all of them, are left out of the layout and the slices.
- Nothing moves on its own: frames are drawn only while dragging, zooming, gliding to a searched name, or the 150 ms fade of a pressed person's lines. No lines until a press; colour says guess / said / did, an arrow says who comes for whom.
- Panels over the canvas: slices (Everyone, each group, each deal's I'm in list), Find, Ask first (most come for them), New faces to introduce (no tie yet, with who could introduce them), the Picked card with a pill to mark their ties in People, and a key.

### D19. Who's close: the organizer seeds ties by dragging faces

- A Who's close tab in /c/admin/directory, admin only. One classmate at a time beside two boxes, Close and Hang out, and the rest of the class as a grid of faces (directory photos, to recognise them). Drag a face into a box, or press it and then the box; back to the class clears it. Each drop saves at once as the organizer's guess both ways (Close 3, Hang out 2) through `setTie`, so behaviour still overrides it. No questions about who would come: just the organizer's view of who is close.
- Nothing on the tab links away. A picker and a Next person pill (the one with fewest marks) change whose people are shown.
- The first version, a card per pair with Name / Chat / Comes for answers, was dropped the same day: the founder found it too much.
- Later, not built: reading other sources into the same guesses (a WhatsApp group export, team lists, professional connections), each kept as its own source so the organizer can see where a tie came from.
### D20. Who's close, the phone game

- Picked from public/demo/mockups-close-game.html ("love both versions, randomize it and mix it up"). Short rounds of random classmates; each round is one of four ways to ask, chosen at random: pick the closest of four, swipe the pair (right Close, up Hang out, left Not close), this or that, sort the crowd. Progress, "+n ties" and "Map n%" make it a game; pairs already answered are not asked again.
- Two versions of one game (`gameDeck`, lib/people/close-game.ts). The organizer at /c/admin/close guesses about any two classmates, with directory photos; each answer is their guess both ways, as on the Who's close tab. A classmate at /c/close answers about themselves only, with animal faces (photos stay the admin's, D16); each answer is `said`, from them to the other (`sayTie`), which outranks the organizer's guess. What a classmate says is never shown to the rest of the class.
- Close saves 3 and Hang out 2. Not close and Don't know save nothing yet: a "known not close" would need a level the tie model does not have.
## Risks / Trade-offs

- [Classmates' details are personal data] → class list SQL stays out of git; tables have RLS on and all grants revoked; only admin pages and server jobs read them; privacy page gains a line; `/remove-me` deletes a contact by email.
- [The founder's marks are subjective] → every fact is labelled stated vs observed; agents are told stated ties are one person's view.
- [Derived fields on thin data mislead] → each derived value carries the count it rests on and is null below a floor (cadence needs ≥3 outings, size ≥3 check-ins).
- [jsonb profile drifts from zod] → one zod schema reads and writes; a CHECK limits stated keys; a test round-trips every field.
- [Overlap with `im-in-if`] → only a read-only view arm, added after its table exists; no shared migration.
- [Randomised tests on people] → the pilot with Cornell students may need Cornell IRB review or an exemption before arms are drawn; `assign` refuses to draw until a switch (`RESEARCH_ON`) is set.
- [Forecasts fitted after the fact] → forecast rows are insert-only and written before the event starts.
- [Two linking paths fight (pledge email vs sign-in)] → only verified sign-in emails link; typed emails only create unlinked contacts.

## Migration Plan

1. One additive migration `20261211100000_people_graph.sql`: `contact`, `contact_tie`, `group_contact`, `group_profile`, `stated_condition`, `assignment`, `turnout_forecast`, `deal_checkin`, views `person_tie_v`, `open_condition_v`, `assignment_v`, `attendance_v`, `research_row_v` (pact arms left out). Safe to run twice; rollback drops them.
2. Class list SQL (from the PDF, kept out of git) inserts 60 contacts with `cohort = 'emba-nyc-2027'`, `source = 'directory'`.
3. Backfill: one statement makes a contact for every distinct `deal_pledge.email` (`source = 'pledge'`).
4. The nightly job (`/api/cron/daily`) gains a step to recompute `group_profile.derived`.
5. Later migration, after `im-in-if` lands: add the pact arms to `open_condition_v`, `assignment_v` and `attendance_v`.

Pages read `peopleReady(q)` (as `dealReady`) and say "run the migration" before step 1.

## Open Questions

1. Should the class itself be a group (an `emba_loop` "EMBA NYC 2027" with all 60 placed), so sub-groups (study teams, running crew) nest under it? Recommended: yes, made by the admin from the directory page with one press.
2. Who may type a group's stated profile after the admin: owners and organizers? (Proposed: a later change.)
4. Does the spring pilot need Cornell IRB review (randomised arms, attendance of students)? Arms stay off until this is answered.
3. Should observed ties from guest codes (people without accounts) map to contacts when a guest's email becomes known?
