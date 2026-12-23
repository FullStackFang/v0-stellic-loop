Size: Large. Stop and report to the founder where a task says so.

Common to every task unless it says otherwise:

- **Constraints:** no change to campus, group or organizer tables, screens or tests; no new dependency; `find_*` tables only; tests first; commit only this task's files on local `main` with `git commit -- <paths>`; no push; mockups stay untracked; logs go to the scratchpad.
- **Verify:** `npx vitest run <the task's test file> --maxWorkers=3` passes; `npx eslint <changed paths>` is clean; `npx tsc --noEmit` shows only the one known error in `app/conga/sim.test.ts`. No `npm test`, no `npm run build`.

## 1. Mockups (stop for the founder's yes)

- [x] 1.1 Clickable mockup `public/demo/mockups-find.html` with three directions
- [x] 1.2 Founder picks a direction: the interview and falling wall, `public/demo/mockups-find-3.html`
- [x] 1.3 The tonight mockup, corrected to four steps with real events
  - **Goal:** he sees the product he described, not the album.
  - **Inputs:** `public/demo/mockups-tonight.html`; `design.md` D0; specs `find-tonight`, `find-going`; real Luma events for New York and Lisbon.
  - **Constraints:** real events shown without Luma's pictures; no real person posed as a friend; phone and laptop.
  - **Acceptance criteria:** three for tonight mixing an event and ideas; the city switch; "None of these"; the chat card; in, not tonight, on, gone; "I'm here" with and without a selfie. No album.
  - **Verify:** every button responds; all on one screen at 1366x650 and 390x664; the founder's yes recorded in `design.md` D0.
  - **Depends on:** 1.2.

## 2. Sources

- [ ] 2.1 One calendar-file source can be added and read, end to end
  - **State:** built and committed (`0e43b97`), tests pass. Left: the hand check, which needs the tables.
  - **Verify:** after 2.2, on localhost add the LES Ecology Center calendar and see its events counted at `/find/admin`.
  - **Rollout and undo:** the migration goes to the shared database only on the founder's yes; undo by dropping the three tables.
  - **Depends on:** 1.2.
- [ ] 2.2 Cities, and Luma by city
  - **Goal:** the best source found, at home and away (`find-sources`: sources, Luma by city, terms recorded, never collected).
  - **Inputs:** `design.md` D1, D2, D4; `lib/find/sources.ts`, `lib/find/read.ts`; saved feeds of New York and Lisbon in `lib/find/__fixtures__/`.
  - **Constraints:** `20261229100000_find_sources.sql` is edited in place, since it has not been run; check that first.
  - **Acceptance criteria:** a source has a city and zone; Luma's start time is right in both cities; the link opens the event; no Luma picture or description is stored; a partiful.com or eventbrite.com address is refused with the stated message.
  - **Verify:** `lib/__tests__/find-sources.test.ts`, `app/find/admin/admin-page.test.tsx`; press "Read now" for New York, London and Lisbon and compare three events with their Luma pages.
  - **State:** built, tests pass; the four live city feeds read into a test database on 2026-12-23 (82 events, every one with a link and a map point), and one start time per city matched its Luma page. Left: "Read now" on localhost, which needs the tables.
  - **Depends on:** 2.1.
- [ ] 2.3 CampusGroups and the Cornell calendar
  - **Goal:** Cornell events for Cornell people (`find-sources`: CampusGroups by school; `find-gate`: who sees a school's events).
  - **Inputs:** 2.2; the feed addresses already on the campus feeds, read only.
  - **Constraints:** nothing behind a sign-in; a 7-second gap between requests to the Cornell calendar.
  - **Acceptance criteria:** events carry Cornell as audience; "Sign in to download the location" shows as "Location on the event page".
  - **Verify:** `lib/__tests__/find-readers.test.ts`.
  - **Depends on:** 2.2.
- [ ] 2.4 Filler feeds: the events plugin, and Parks if its terms allow
  - **Goal:** museums and parks (`find-sources`: terms recorded, cancelled, repeating).
  - **Inputs:** `design.md` D2; `https://www.nycgovparks.org/bigapps`.
  - **Constraints:** Parks is added switched off with its terms noted; the founder turns it on.
  - **Acceptance criteria:** both readers turn their samples into events; "CANCELED:" is cancelled; what the Parks terms say is in `design.md`.
  - **Verify:** `lib/__tests__/find-readers.test.ts`.
  - **Depends on:** 2.2.
- [ ] 2.5 The same event twice, gone events, and the daily job
  - **Goal:** no duplicates and nothing stale (`find-sources`: same event, cancelled and vanished, reading).
  - **Inputs:** `design.md` D3; `eventFor` in `lib/campus/agent.ts`; `app/api/cron/campus-feeds/route.ts`; `vercel.json`.
  - **Constraints:** `eventFor` behaves as before; the job checks `CRON_SECRET`.
  - **Acceptance criteria:** two sources' copies become one event with two source rows; an event missing from a later read is gone; each source is read once a day.
  - **Verify:** `lib/__tests__/find-dedup.test.ts`, `lib/__tests__/campus-ext.test.ts`.
  - **Depends on:** 2.3, 2.4.
- [ ] 2.6 Each event is tagged and judged
  - **Goal:** only good things reach the three (`find-event-reading`: all).
  - **Inputs:** `design.md` D5; `lib/campus/event-reader.ts`; `lib/campus/words.ts`.
  - **Constraints:** the model is stubbed in tests; only title, place and short description are sent.
  - **Acceptance criteria:** the spec's scenarios pass; "B2B AI Mixer" is work and "Backgammon Night" is not; admin can hide, star and correct.
  - **Verify:** `lib/__tests__/find-reading.test.ts`.
  - **Rollout and undo:** migration adds `find_event_reading`; undo by dropping it.
  - **Depends on:** 2.5.

## 3. Ideas and the three

- [ ] 3.1 About 30 ideas and 20 checked places
  - **Goal:** something good every night (`find-tonight`: ideas name only checked places).
  - **Inputs:** `design.md` D6.
  - **Constraints:** hours come from the place itself, with the date and the address read; anything that could not be confirmed is left out and listed; photographs are free to use, with credit; no paid pictures without the founder's yes.
  - **Acceptance criteria:** both files pass a shape test; the founder has read the list.
  - **Verify:** `lib/__tests__/find-ideas.test.ts`; the founder's reply.
  - **Depends on:** 1.3.
- [ ] 3.2 Choosing the three
  - **Goal:** the choice, as pure functions (`find-tonight`: three things, events first, checked places, the city, what gets people out).
  - **Inputs:** `design.md` D6, D7; 2.6; 3.1.
  - **Constraints:** no fetch and no model call when the page opens.
  - **Acceptance criteria:** the scenarios of the named requirements pass, among them a closing café, 25 December, late evening, Lisbon time, and the same three all evening.
  - **Verify:** `lib/__tests__/find-tonight.test.ts`.
  - **Rollout and undo:** migration adds `find_shown`; undo by dropping it.
  - **Depends on:** 2.6, 3.1.
- [ ] 3.3 The `/find` page, for admins
  - **Goal:** the founder can open it any evening (`find-tonight`: what each shows, changing an idea; `find-gate`: admins only).
  - **Inputs:** 1.3; 3.2; the Next.js guides in `node_modules/next/dist/docs/` for the pages touched.
  - **Constraints:** built from the mockup's shapes; no dead buttons, so "None of these" waits for 6.3.
  - **Acceptance criteria:** three real things for tonight; Tomorrow; the city; change time or place; write your own; fits one screen at both sizes; keyboard works.
  - **Verify:** `app/find/find-page.test.tsx`; on localhost beside the mockup; not-found for a non-admin.
  - **Depends on:** 3.2.

## 4. The link

- [ ] 4.1 Send, in or not, on, gone
  - **Goal:** the heart of it (`find-going`: one link, in or not, one yes, a private no, gone, the original event).
  - **Inputs:** `design.md` D8; `outingPreview` in `lib/campus/outings.ts` and the share page's preview image as patterns.
  - **Constraints:** states are worked out, never stored; no account, phone or email asked.
  - **Acceptance criteria:** the scenarios pass, including two answers at once, a private no, and the link after the start.
  - **Verify:** `lib/__tests__/find-going.test.ts`, `app/find/link-page.test.tsx`; send a link between two browsers on localhost.
  - **Rollout and undo:** migration adds `find_plan`, `find_answer`; undo by dropping them.
  - **Depends on:** 3.3.
- [ ] 4.2 "I'm here", with a selfie
  - **Goal:** to know who turned up (`find-going`: I'm here, the selfie, names do not travel).
  - **Inputs:** `design.md` D9; how group pictures are stored.
  - **Constraints:** location data is removed before the picture leaves the phone; no face recognition; the selfie appears nowhere else.
  - **Acceptance criteria:** the scenarios pass, including deletion after seven days and typed names removed after thirty.
  - **Verify:** `lib/__tests__/find-going.test.ts` (here cases); on localhost with a picture that carries a location.
  - **Rollout and undo:** migration adds `find_selfie`; undo by dropping it.
  - **Depends on:** 4.1.
- [ ] 4.3 The four numbers, and My information
  - **Goal:** to know whether links become nights out (`find-measure`: all; `member-control` delta).
  - **Inputs:** 4.2; `lib/people/my-information.ts`; `lib/emba/privacy.ts`.
  - **Constraints:** existing My information tests stay green.
  - **Acceptance criteria:** the spec's scenarios pass; download and delete cover Find.
  - **Verify:** `lib/__tests__/find-measure.test.ts`, `app/groups/me/me-page.test.tsx`.
  - **Depends on:** 4.2.
- [ ] 4.4 Report to the founder, before anyone else is let in
  - **Goal:** his go-ahead for a first test with about ten people.
  - **Acceptance criteria:** the report shows seven evenings of real picks for New York, how many were events and how many ideas, a count per source taken in the second week of January, and what was weak.
  - **Verify:** the founder replies.
  - **Depends on:** 4.3.

## 5. Opening it

- [ ] 5.1 Permissions and the gate
  - **Goal:** open to anyone, with only what may be shown (`find-gate`: all; `find-sources`: before permission).
  - **Inputs:** `design.md` D11, D12; `campus_school_ask`; `campusOf` in `lib/campus/people.ts`.
  - **Constraints:** the founder sends the letters; nothing is sent for him; the campus gate tests stay as they are.
  - **Acceptance criteria:** letters to Luma, the Cornell CampusGroups office and each newsletter are drafted; a source without a permission date is hidden from everyone but admins; a signed-out visitor never sees a school's event.
  - **Verify:** `lib/__tests__/find-gate.test.ts`.
  - **Depends on:** 4.4.

## 6. More ways in

- [ ] 6.1 Adding by link, by hand and by forwarding
  - **Goal:** Partiful and Eventbrite, one at a time, the allowed way (`find-publish`: pasting, who sees it, waiting, forwarding).
  - **Inputs:** `design.md` D2, D10; the linked-event reader behind `loop-group-event-links`.
  - **Constraints:** no request to Partiful or Eventbrite, proved by a test; the mail service and its cost are put to the founder before an address is made.
  - **Acceptance criteria:** the scenarios pass; a private invitation cannot be approved.
  - **Verify:** `lib/__tests__/find-publish.test.ts`.
  - **Depends on:** 4.4.
- [ ] 6.2 Newsletters
  - **Goal:** the things nobody puts in a feed (`find-publish`: newsletters).
  - **Inputs:** 6.1; two saved issues as samples; the founder's list, starting with The Skint and Nonsense NYC, then Cornell's.
  - **Constraints:** facts and a link only; the email is not kept; an instruction inside an email does nothing, proved by a test.
  - **Acceptance criteria:** one saved issue gives its dated events, each once, with no sentence copied.
  - **Verify:** `lib/__tests__/find-newsletter.test.ts`; compare one issue by hand.
  - **Depends on:** 6.1.
- [ ] 6.3 "None of these": the questions and the wall
  - **Goal:** the approved interview, as the second step (`find-search`: all).
  - **Inputs:** `public/demo/mockups-find-3.html`; 3.2.
  - **Constraints:** three questions at most, tonight and tomorrow only; model answers limited to a fixed set, with a daily ceiling.
  - **Acceptance criteria:** the scenarios pass; the wall is not redrawn between answers.
  - **Verify:** `lib/__tests__/find-search.test.ts`, `app/find/find-page.test.tsx`.
  - **Rollout and undo:** migration adds `find_phrase` (words and their reading, no person); undo by dropping it.
  - **Depends on:** 4.4.
- [ ] 6.4 An Eventbrite organizer connects their account
  - **Goal:** Eventbrite events with consent (`find-sources`: never collected).
  - **Inputs:** Eventbrite's API terms; an app registration made by the founder.
  - **Constraints:** built only once one real organizer has asked for it; past events are removed.
  - **Acceptance criteria:** connect, read, disconnect; nothing past is stored.
  - **Verify:** `lib/__tests__/find-eventbrite.test.ts`.
  - **Depends on:** 5.1.
- [ ] 6.5 Final check and report
  - **Constraints:** one production build, once, with no dev server running.
  - **Acceptance criteria:** every scenario has a passing test or a recorded hand check.
  - **Verify:** the affected test files, `npx tsc --noEmit`, then `npm run build` once; the founder replies.
  - **Depends on:** 5.1, 6.2, 6.3.
