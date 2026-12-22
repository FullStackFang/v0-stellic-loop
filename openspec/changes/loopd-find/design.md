## Context

The repo already reads calendar feeds, tags events with a small model, ranks events against a person's kept interests, records wants, and sends mail through an outbox. All of it is keyed to a school campus: a person with no school has no campus, and every feed, event, tag and want carries a `campus_id`.

The founder decided Find gets its own design, fitted to its use, and shares only code with the campus side. He also decided the school gate stays, that every search is a want, that interests are learned and never picked from a list, and that a curated short list matters more than an exhaustive one.

Feed research on 2026-12-22 fetched every source named here. Its findings that shape this design:

- NYC Parks is the largest source (about 430 events per two weeks) and is a data file, not a calendar file. Coordinates are on every event.
- Sites on the common events plugin cap their calendar file at 30 events, while their data address holds everything (Prospect Park: 30 against 491).
- Place text is usually a venue name with no borough. Coordinates are better filled than addresses.
- Cornell publishes almost nothing for New York. Cornell Tech's student calendar hides 34 of 43 locations behind sign-in.
- The Parks site's robots file disallows the folder its events file sits in. The developer terms could not be opened.
- All three public library systems refuse automated reading.

Standing rules from the founder that bind this work: a clickable mockup before any screen is built; every clickable thing is a pill; no bare floating text; no scroll bars; no dashed lines; ranking stays silent; work lands on local `main` only; no Docker; affected tests only; no build to check data work.

## Goals / Non-Goals

**Goals:**

- The founder can search real New York events on `/find` as soon as the first sources are read.
- The short list is good enough to trust: few results, all real, upcoming and correctly dated.
- Every search is kept as a structured record that later work can learn from.
- Sources are always distinguishable, and a source can be added, paused or turned down without code.
- The whole thing can be removed by dropping `find_*` tables and two folders.

**Non-Goals:**

- Replacing the campus screen, its search box, its feeds or its wants.
- Searching the live web at the moment of asking.
- Knowing whether a person actually went.
- Sending any mail before the delivery milestone.

## Decisions

### D0. The chosen direction (2026-12-22)

The founder picked "The bear and the wall" in `public/demo/mockups-find-3.html` ("this looks fun and i like it lets do this"), after turning down a search box and combining two later directions. The mockup is the reference for layout, wording and movement; its nine views are the states to build. What he asked for along the way, and which the build must keep:

- It must read as "help me find things", by asking, as ESAI does, in Loopd's own look.
- One centred column. Nothing overlaps the edge of a card. No empty side areas.
- A new answer never redraws the wall; only what no longer fits leaves.
- Pictures first, few picks, and real photographs only.
- All picks on one screen, laptop and phone.
- Every event on the wall opens at any point.
- Names on tiles always come with dates.
- Saving, calendar, following and a list are part of it.
- People you know show on events; names are off until the person says otherwise.

Made up in the mockup and real only when built: the people, the reply to "Ask to go", sign-in, email and the live calendar.

### D1. Own tables, shared code

New tables, all prefixed `find_`. No `campus_id` on any of them.

| Table | Holds |
|---|---|
| `find_source` | name, kind (`ics`, `parks`, `tribe`, `localist`, `luma`), url, audience (`public` or a school slug), home borough and coordinates, tier (`city`, `institution`, `organization`), weight, on/off, terms note, last read time, last result, event count |
| `find_event` | title, start, end, all-day, place name, address, lat, lon, borough, neighbourhood, short description, link to the original, cancelled time, gone time, first seen, last seen, origin (`source` or `member`), added by, approved time, hidden time, starred time, picture address, whether the picture is a photograph, host name |
| `find_event_source` | event, source, the source's own id, link. One event may have several rows |
| `find_event_reading` | event, tags, judgement, model or rule, text hash, corrected-by-hand flag |
| `find_want` | person, answers, first words, current reading (what, when, where, tags), condition ("someone to go with"), open or closed, created, last asked |
| `find_want_turn` | want, words, reading after this turn, results shown |
| `find_add` | person, event, saved time, hidden-here flag |
| `find_person` | person, show my name (empty until asked, then yes or no), calendar address token |
| `find_follow` | person, host name, source |
| `find_ask` | event, asker, asked, sent time, answer, answered time |
| `find_phrase` | normalised words, question, reading, model or rule, times seen. No person |
| `find_learned_hidden` | person, item |
| `find_shown_long` | person, event, week (D7) |
| `find_click` | person, event, time |

*Why not one more campus:* the campus tables assume a school owns everything, and `addCampus` requires an email domain. The founder asked for a design fitted to the use. *Alternative considered:* a "New York" campus row; rejected for that reason, and because wants on the campus side need a dated plan.

### D2. One reader per format, one shape out

Each format has a small reader that returns the same event shape. `ics` reuses `parseFeed`. `tribe` reads the plugin's data address page by page. `localist` reads the calendar system's data address with a location filter. `parks` reads the Parks file. `luma` is `ics` with the link taken from the first description line.

All fetching goes through `lib/guarded-fetch.ts` with a user agent naming Loopd and a contact address from `CONTACT_EMAIL`. Each source is read once a day; a source may declare a longer gap. A failed read records the error, keeps the old events and waits for the next day.

*Alternative considered:* calendar files only. Rejected: it loses Parks and caps most museums at 30 events.

### D3. Repeats and the same event twice

Every feed researched publishes repeats as separate instances, so `RRULE` expansion is written for `ics` only, bounded to 60 days ahead, and tested against a sample file in the repo.

Within a source, the source's own id identifies an event. Across sources, two events are the same when the normalised title matches, the starts are within 15 minutes, and the place matches (same coordinates within 150 metres, or the same normalised place name). The event keeps a `find_event_source` row for each. The matcher is the logic of `eventFor` in `lib/campus/agent.ts`, lifted into a shared pure function.

### D4. Location from coordinates

A boundaries file for the city's neighbourhood areas is checked into `lib/find/data/`. A pure function tests which area a point falls in and returns borough and neighbourhood. An event with no coordinates takes the source's home borough and has no neighbourhood. A hidden location shows "Location on the event page".

*Why no geocoding service:* the large feeds already carry coordinates, and a service is a dependency and a cost. *Alternative considered:* asking each person for a borough at sign-up; dropped, because "near Midtown" in a search or a "Near me" pill does the job.

### D5. Reading an event

On arrival, and again only when its text changes, an event is read by the small model through the AI Gateway wrapper the campus readers use. It returns up to three free tags and a judgement: `good`, `weak` or `not an event`, from four checks (a real thing to turn up to, open to the public, a clear time, a clear place). Tags are merged with the same-word table so "run club" and "running" count together.

When the model is off or fails, word rules give the tags and the judgement is `weak` unless title, time and place are all present. A hand correction is never overwritten by a later reading.

Switch: `FIND_READER_MODEL=on`, as with the other readers. The model is a constant in code, as elsewhere in the repo.

### D6. Reading a person's words

Ready answers are fixed rules and cost nothing. Typed words go through four steps and stop at the first that answers:

1. The kept phrase list (`find_phrase`), matched after lower-casing and same-word merging.
2. A small model hosted by Ollama, on the founder's existing plan (`OLLAMA_API_KEY`).
3. The small model behind the AI Gateway wrapper, when the first is slow, down or over its limit.
4. Plain matching against title, place and tags.

The model may only answer with tags, days and places from a fixed set, checked with the schema library already in the repo; anything else counts as a failure. A model answer is added to the phrase list, so the same words are free next time and the founder can correct it once for everyone. The words are kept without the person. A daily ceiling on model calls is a constant in code; past it, step 4 answers. A pasted link is recognised first and goes to publishing (D10).

### D7. Choosing the wall and the picks

Candidates are upcoming, not cancelled, not gone, not hidden, visible to this person's audience, and judged `good`. They are scored by fit to the reading, then by the person's learned items and networks, then by the source's weight, then by date. Between events that fit equally, one with a photograph goes first. When the person said they have nobody to go with, events saved by people in their networks go ahead of equal ones. A starred event goes first. There are at most three picks, and only events above a fit floor, so a thin week shows fewer.

The wall is the same candidates before scoring, those with photographs first, up to about 40, so the page stays quick on a phone. Everything else is still reached by the answers.

Pictures are shown from the source's own address and are not copied. A picture that fails to load falls back to the name-and-date tile.

"This week for you" is the same selection with no answers: the next seven days, scored by learned items and networks. The weekly email uses it.

An event running longer than seven days is left out of "This week for you" unless someone in the person's networks added it in the last seven days or it matches a learned item closely, and then it is shown in one week's list only. A `find_shown_long` row (person, event, week) records that it was shown.

Scoring reuses the shape of `scoreParts` in `lib/campus/picks.ts`. Nothing on the page says why a result ranked where it did.

### D8. A want and its thread

A signed-in person's answers create a `find_want`; changing the picks adds a `find_want_turn`; "Start over" begins a new one. Signed out, answers and saves live in the browser and are written on sign-in in the same visit. A want is "still looking" while its last turn returned nothing above the floor and the person has not closed it.

Two wants are similar when their readings share the same "what" after same-word merging and overlap in where and when. Similar wants are counted for the founder, and later shown to people as a count.

### D9. Networks, names and asking

A person's networks are their confirmed school (and its family, so the three Cornell campuses count together) and the groups they are in. Both are read from existing tables. One function answers "who may this viewer see on this event": the people who saved it, share a network with the viewer, have show-my-name on and have not hidden themself there. Everyone else is a number. The same function serves the wall, the panel, wants, ranking and asking, so no screen can show a name another would hide. It runs on the server; the page is never sent a hidden name.

Names are off by default and asked about once, at the first save while signed in. *Alternative considered:* names on from the start; it fills up faster, but saving would publish a person's plans without their knowing.

Asking someone gives away the asker's name even when they are only counted, so the button takes two presses and says who will see it. A no is never reported. Until the delivery milestone an ask appears only in the asked person's list; the email comes with D14.

### D10. Publishing by link

A pasted link is fetched once through the guarded fetcher and read for the event details a page publishes about itself. The repo already does this for group event links; that reader is reused. The event is shown back to confirm, then stored with origin `member`. It is visible to the adder and their networks at once, and to everyone when the founder approves it.

### D11. The gate

The public part of `/find` opens for anyone. A school's sources and people need a school on the existing `campus_person` table. An approved request writes that row, so the existing check answers the question.

*Changed on 2026-12-22:* Find was to be closed to anyone without a confirmed school. The chosen mockup shows picks before sign-in, so the school now guards only what belongs to the school. A request reuses `campus_school_ask` with a LinkedIn address added.

Until the gate milestone, `/find` answers only to admins, by `isAdmin`.

### D12. Admin lives at `/find/admin`

The campus admin's tabs are per campus, so Find gets its own page with the same gate: Sources, Events, Wants, Requests, Numbers. Wants show words and readings grouped by similarity; the person is hidden until one want is opened.

### D13. The test questions

`lib/find/data/questions.json` holds the 15 questions. `scripts/find-questions.ts` runs each against the search function and writes the picks with source and date to the scratchpad. The comparison with Google and an assistant is done once by hand and recorded in this file's open questions.

### D14. Clicks, then mail

The button to the original page goes through `/api/find/go/[id]`, which records a `find_click` and redirects. Mail comes last: a weekly selection stored as a draft, approved in admin, sent through the existing sender and frame, with a one-click stop for this kind of mail.

## Risks / Trade-offs

- **Parks terms are unverified** → the source is added switched off; task 2.3 reads the terms and the founder reviews before it is turned on. Without it the first week holds about 60 events, not 250.
- **Cornell content is thin** → accepted. Cornell's value at first is the people line, and the founder adds club calendars by their address.
- **Nobody you know is on it yet** → start with one group that already knows each other, the founder's own class, before opening wider. Below two, no number is shown.
- **Sources without pictures** → a source with none feeds only typed searches at first; "does it come with good photos" is part of choosing a source.
- **An open page invites automated use** → the daily ceiling on model calls (D6) bounds the cost, and signed-out visitors get the phrase list and plain matching first.
- **The model misjudges an event** → the judgement only moves an event on or off the wall; nothing is deleted, and a hand correction sticks.
- **A day-one person has no history** → "This week for you" falls back to source weight and date.
- **Searches are personal** → each person sees and can remove their own; admin hides the person by default; export and delete cover them.
- **A second events store beside the campus one** → accepted on the founder's decision. The shared matcher and readers keep the logic in one place.
- **One database** → every migration is additive and carries its rollback in a comment, as the repo's migrations do.

## Migration Plan

1. Additive migrations per milestone, applied to the one hosted database.
2. `/find` is admin-only until the gate milestone, so nothing reaches members early.
3. Undo: switch every source off, remove the `vercel.json` entry, drop the `find_*` tables. No existing table is altered except `campus_school_ask`, which gains one nullable column.

## Open Questions

- Does Find become the first page a confirmed person sees? This change only adds a way in from "Not in a group yet" and from the side panel.
- Do the Parks developer terms allow a daily read? (Task 2.3.)
- Result of the one-time comparison with Google and an assistant. (Task 3.5.)
- Which area to fill first. Proposed: the Upper East Side and Roosevelt Island. (Task 2.6.)
- What number a want must reach, and whether it differs by kind. (Delivery milestone.)
