Size: Large. Six milestones; stop and report to the founder after each.

Common to every task unless it says otherwise:

- **Constraints:** no change to campus, group or organizer tables, screens or tests; no new dependency; `find_*` tables only; commit only this task's files on local `main` with `git commit -- <paths>`; no push; mockups stay untracked; logs go to the scratchpad.
- **Verify:** `npx vitest run <the task's test file> --maxWorkers=3` passes; `npx eslint <changed paths>` is clean; `npx tsc --noEmit` shows only the one known error in `app/conga/sim.test.ts`. No `npm test`, no `npm run build`.

## 1. Mockup (stop for the founder's yes)

- [x] 1.1 Clickable mockup `public/demo/mockups-find.html` with three directions, phone and laptop
  - **Goal:** the founder picks the look of Find before any screen is built.
  - **Inputs:** specs `find-search`, `find-wants`, `find-list`, `find-learned`, `find-gate`; `docs/loop-campus-design.md`; `app/c/campus.css`.
  - **Constraints:** ESAI and gamma are inspiration only, in Loopd's look; every clickable thing is a pill; no bare floating text; no scroll bars; no dashed lines; real colour and faces, not wireframes; each frame opens in the state that differs.
  - **Acceptance criteria:** each direction shows the page with "This week for you", a search with five results, the narrowing reply, "2 good matches", nothing found, Your list, What Loopd learned, and the request page; all on a phone frame and a laptop frame.
  - **Verify:** open `http://localhost:3000/demo/mockups-find.html`; every pill in every frame responds.
  - **Depends on:** none.
- [x] 1.2 Founder picks a direction; record the pick in `design.md`
  - **Goal:** one agreed look.
  - **Inputs:** 1.1.
  - **Constraints:** nothing is built until this is ticked.
  - **Acceptance criteria:** `design.md` names the chosen direction and any changes asked for.
  - **Verify:** by reading `design.md`.
  - **Depends on:** 1.1.

## 2. Milestone 1a: sources read in

- [ ] 2.1 One calendar-file source can be added and read, end to end
  - **Goal:** an admin adds a source and its events are stored (`find-sources`: sources, reading, what is kept).
  - **Inputs:** `design.md` D1, D2; `lib/campus/import.ts` (`parseFeed`); `lib/guarded-fetch.ts`; `lib/campus/admin.ts`; a sample `.ics` checked into `lib/find/__fixtures__/`.
  - **Constraints:** tests first; additive migration with its rollback in a comment; user agent from `CONTACT_EMAIL`.
  - **Acceptance criteria:** `find_source` and `find_event` exist, with picture address and host name on the event; adding the sample source and reading it stores its events with UTC times; a failed read records the error and keeps earlier events; `/find/admin` (admins only) lists sources with last read, result, count, "Read now", add, on/off.
  - **Verify:** `lib/__tests__/find-sources.test.ts`; on localhost add the LES Ecology Center calendar file and see its events counted.
  - **Rollout and undo:** apply the migration to the hosted database; undo by dropping `find_source`, `find_event`, `find_event_source`.
  - **Depends on:** 1.2.
- [ ] 2.2 Readers for the events plugin, the Cornell calendar system and Luma
  - **Goal:** the same event shape from three more formats (`find-sources`: sources).
  - **Inputs:** `design.md` D2; the fetched samples in the scratchpad `feeds` folder; 2.1.
  - **Constraints:** tests first, against saved sample files, never the live sites; paging stops at 60 days ahead; a 7-second gap between requests to the Cornell system.
  - **Acceptance criteria:** each reader turns its sample into events with title, start, end, place, coordinates where present, link, and the picture and host where present; a source marked "local times stamped UTC" is corrected; Luma's link comes from the first description line.
  - **Verify:** `lib/__tests__/find-readers.test.ts`.
  - **Depends on:** 2.1.
- [ ] 2.3 NYC Parks: read the terms, then the reader
  - **Goal:** the largest source, added only if allowed (`find-sources`: terms recorded).
  - **Inputs:** `https://www.nycgovparks.org/bigapps` and the site's robots file; the Parks sample in the scratchpad.
  - **Constraints:** the source is created switched off with a terms note; it is turned on only after the founder has read the note.
  - **Acceptance criteria:** `design.md` open questions records what the terms say; the reader stores Parks events with coordinates and marks "CANCELED:" titles cancelled; the source is off until an admin turns it on.
  - **Verify:** `lib/__tests__/find-readers.test.ts` (Parks cases); the founder's yes or no recorded in `design.md`.
  - **Depends on:** 2.2.
- [ ] 2.4 Repeats, cancelled and gone, and the same event from two sources
  - **Goal:** no duplicates and nothing stale (`find-sources`: cancelled, repeating, same event).
  - **Inputs:** `design.md` D3; `eventFor` in `lib/campus/agent.ts`.
  - **Constraints:** tests first; the matcher is a pure function shared with `eventFor`, whose behaviour and tests do not change.
  - **Acceptance criteria:** a weekly entry gives one event per date for 60 days; an event missing from a later read before its start is marked gone; two sources' copies of one event become one event with two source rows; same title on different days stays two.
  - **Verify:** `lib/__tests__/find-dedup.test.ts`; `lib/__tests__/campus-ext.test.ts` still passes.
  - **Depends on:** 2.2.
- [ ] 2.5 Borough and neighbourhood from coordinates
  - **Goal:** every event placed (`find-sources`: borough and neighbourhood).
  - **Inputs:** `design.md` D4; the city's neighbourhood boundaries file, saved under `lib/find/data/`.
  - **Constraints:** tests first; a pure point-in-area function, no library, no service.
  - **Acceptance criteria:** the three scenarios in the spec pass; the boundaries file is under 2 MB.
  - **Verify:** `lib/__tests__/find-place.test.ts`.
  - **Depends on:** 2.1.
- [ ] 2.6 The daily job and the starting sources
  - **Goal:** the agreed sources are read every day (`find-sources`: reading).
  - **Inputs:** `vercel.json`; `app/api/cron/campus-feeds/route.ts`; the starting set in the founder's round 5 answer (New York public: Luma New York, Prospect Park, LES Ecology Center, Battery Park City, Museum of the Moving Image, Transit Museum, Green-Wood, El Museo del Barrio, Museum of Chinese in America, Randall's Island, and Parks if 2.3 allows; Cornell: alumni New York area, Cornell Tech student calendar, Cornell main calendar located in the city).
  - **Constraints:** checked against `CRON_SECRET` like the other jobs; a seed migration inserts the sources, each with tier and home borough.
  - **Acceptance criteria:** the job reads each on source once a day and respects a source's stated gap; the sources page shows every starting source with a count.
  - **Verify:** `lib/__tests__/find-sources.test.ts` (job cases); press "Read now" on each source on localhost and report, per source, the number of events in the next seven days and how many have a photograph.
  - **Rollout and undo:** the `vercel.json` entry goes out with the next deploy by the founder; undo by removing the entry and switching sources off.
  - **Depends on:** 2.3, 2.4, 2.5.

## 3. Milestone 1b: reading events and searching (admins only)

- [ ] 3.1 Each event is tagged and judged on arrival
  - **Goal:** tags and a judgement per event (`find-event-reading`: read once, free tags, without the model).
  - **Inputs:** `design.md` D5; `lib/campus/event-reader.ts`; `lib/campus/intent-reader-gateway.ts`; `lib/campus/words.ts`.
  - **Constraints:** tests first with the model stubbed; only title, place and short description are sent; switch `FIND_READER_MODEL=on`.
  - **Acceptance criteria:** the spec's scenarios pass, including the fallback and "unchanged text is not read again".
  - **Verify:** `lib/__tests__/find-reading.test.ts`.
  - **Rollout and undo:** migration adds `find_event_reading`; undo by dropping it.
  - **Depends on:** 2.6.
- [ ] 3.2 Hand controls in admin
  - **Goal:** the founder can hide, star, correct and weight (`find-event-reading`: hand controls).
  - **Inputs:** 3.1; `app/c/admin/` for the admin pattern.
  - **Constraints:** a hand correction survives a later reading.
  - **Acceptance criteria:** `/find/admin` Events is a searchable table with tags and judgement, with hide, star and correct; Sources has a weight control.
  - **Verify:** `lib/__tests__/find-reading.test.ts` (correction cases); try each control on localhost.
  - **Depends on:** 3.1.
- [ ] 3.3 Answers choose the wall and the picks
  - **Goal:** the choosing itself, as functions (`find-search`: words read, only gathered, three picks, pictures first, this week for you, who sees which sources; `find-event-reading`: weak events, long-running).
  - **Inputs:** `design.md` D6, D7; `lib/campus/picks.ts`; `lib/campus/intent-reader.ts`.
  - **Constraints:** tests first with the model stubbed; no fetch at search time.
  - **Acceptance criteria:** the scenarios of the named requirements pass; never a past, cancelled, gone or hidden event; never the same event twice; at most three picks; "a short walk" typed twice makes one model call; past the daily ceiling no call is made.
  - **Verify:** `lib/__tests__/find-search.test.ts`.
  - **Rollout and undo:** migration adds `find_phrase`; undo by dropping it.
  - **Depends on:** 3.1.
- [ ] 3.4 The `/find` page in the chosen look, for admins
  - **Goal:** the founder can use it (`find-search`: opens by asking, each answer removes, any event opens, dates with names, changing the picks, what a pick shows, the event panel; `find-gate`: admins only at first).
  - **Inputs:** 1.2; 3.3; `node_modules/next/dist/docs/` for the pages touched.
  - **Constraints:** built from the mockup's own shapes; anyone but an admin gets not-found; "Event page" goes straight to the original page for now; people, saving, following and the list are left out until milestone 2, not shown as dead buttons.
  - **Acceptance criteria:** the four questions, the wall, the picks and the panel work with real events; the wall is not redrawn between answers; every wall event opens at every question; picks fit one screen at 1366x650 and 390x664; keyboard and reduced motion work.
  - **Verify:** `app/find/find-page.test.tsx`; on localhost answer the questions as an admin and type "something outdoors Saturday morning"; compare each view with the mockup; open `/find` as a non-admin and get not-found.
  - **Depends on:** 3.3.
- [ ] 3.5 The 15 test questions, and the one-time comparison
  - **Goal:** a fixed measure of quality (`find-measure`: test questions).
  - **Inputs:** `design.md` D13; the 15 questions in the founder's round 5 answer.
  - **Constraints:** output goes to the scratchpad, never the repo; no members see the questions.
  - **Acceptance criteria:** `lib/find/data/questions.json` holds the 15; `scripts/find-questions.ts` writes 15 blocks; `design.md` records, per question, whether Loopd, Google and one assistant each returned a real, upcoming, correct event.
  - **Verify:** run `npx tsx scripts/find-questions.ts` and read the output file.
  - **Depends on:** 3.4.
- [ ] 3.6 Report milestone 1 to the founder
  - **Goal:** his go-ahead for milestone 2.
  - **Inputs:** 2.6, 3.5.
  - **Constraints:** none beyond the common ones.
  - **Acceptance criteria:** the report gives events in the next seven days by source, the test results, and what was weak.
  - **Verify:** the founder replies.
  - **Depends on:** 3.5.

## 4. Milestone 2: wants, Your list, people, what Loopd learned

- [ ] 4.1 Every set of answers is stored as a want, "Not on yet" included
  - **Goal:** the record of what people look for (`find-wants`: every search, same want, not on yet, own wants removable).
  - **Inputs:** `design.md` D8; 3.3.
  - **Constraints:** tests first.
  - **Acceptance criteria:** a signed-in person's answers create a want; changing the picks adds a turn; "Start over" starts a new one; pottery with "Someone to go with" is kept with its condition; signed-out answers are written on sign-in in the same visit; removing a want deletes it and its turns.
  - **Verify:** `lib/__tests__/find-wants.test.ts`; `app/find/find-page.test.tsx` (changing the picks).
  - **Rollout and undo:** migration adds `find_want`, `find_want_turn`; undo by dropping them.
  - **Depends on:** 3.6.
- [ ] 4.2 Save, follow, calendar, and Your list
  - **Goal:** one place to review later (`find-list`: saving, Your list, calendar, following; `find-wants`: still looking).
  - **Inputs:** 4.1; 1.2; `lib/emba/team-calendar.ts` (`newFeedAddress`, `calendarFeed`) and its route `/api/calendar/[token]/loop.ics`; the Google link in `app/deal/[slug]/page.tsx`.
  - **Constraints:** saving asks nothing about going; the calendar code is reused, not copied, and group calendars behave as before.
  - **Acceptance criteria:** the spec's scenarios pass, including a later-arriving event appearing under its want and a cancelled added event staying marked.
  - **Verify:** `lib/__tests__/find-list.test.ts`; `app/find/list-page.test.tsx`; the existing calendar tests.
  - **Rollout and undo:** migration adds `find_add`, `find_person`, `find_follow`; undo by dropping them.
  - **Depends on:** 4.1.
- [ ] 4.3 People you know, names, and asking to go
  - **Goal:** what your networks are doing (`find-list`: people line, names off, hide me, ask to go, going alone; `find-wants`: others who want it too, what the founder sees).
  - **Inputs:** `design.md` D8, D9; `lib/campus/family.ts`; group membership reads in `lib/emba/`.
  - **Constraints:** tests first; one server function decides who may be named and every screen uses it; a hidden name is never sent to the page; a count below two shows nothing; no email is sent.
  - **Acceptance criteria:** the spec's scenarios pass; `/find/admin` Wants lists similar groups with counts, words and readings, the person hidden until one is opened.
  - **Verify:** `lib/__tests__/find-people.test.ts`; on localhost with two test accounts, save, show, hide, ask, and answer yes and no.
  - **Rollout and undo:** migration adds `find_ask`; undo by dropping it.
  - **Depends on:** 4.2.
- [ ] 4.4 What Loopd has learned, and My information
  - **Goal:** the record a person can see, remove and download (`find-learned`: all; `member-control` delta).
  - **Inputs:** `lib/people/my-information.ts`; `lib/emba/privacy.ts`; `lib/campus/groups-found.ts`; `getPortalPrincipal`.
  - **Constraints:** existing history is read, never copied or changed; the purge and export lists gain the `find_*` tables; existing My information tests stay green.
  - **Acceptance criteria:** `/find/you` lists learned items with where each came from and a remove pill; a removed item stops affecting results; My information opens for a person in no group who can open Find; download and delete cover searches, adds, clicks and learned items.
  - **Verify:** `lib/__tests__/find-learned.test.ts`; `app/groups/me/me-page.test.tsx`.
  - **Rollout and undo:** migration adds `find_learned_hidden`, `find_shown_long`; undo by dropping them.
  - **Depends on:** 4.2.
- [ ] 4.5 Rerun the test questions and report milestone 2
  - **Goal:** his go-ahead for the gate.
  - **Inputs:** 3.5.
  - **Constraints:** none beyond the common ones.
  - **Acceptance criteria:** the report compares this run with milestone 1's.
  - **Verify:** the founder replies.
  - **Depends on:** 4.3, 4.4.

## 5. Milestone 3: the gate

- [ ] 5.1 Public events open to anyone; school things for confirmed people
  - **Goal:** the gate, alumni included (`find-gate`: public open, asking, approval; `after-sign-in` delta).
  - **Inputs:** `design.md` D11; `supabase/migrations/20261119200000_campus_school_ask.sql`; `lib/campus/people.ts` (`campusOf`); `components/campus/no-school.tsx` (`ConnectLinkedin`); `lib/home/landing.ts`; `app/groups/page.tsx`.
  - **Constraints:** tests first; approval writes the existing school row, so no new guard; `campus_school_ask` gains one nullable column only; the campus gate tests stay green.
  - **Acceptance criteria:** the spec's scenarios pass; `/find/admin` Requests lists waiting requests with Approve and Decline; "Not in a group yet" shows the fourth choice; the side panel has a way in to Find; a signed-out visitor gets picks and never sees a school's event or a person's name.
  - **Verify:** `lib/__tests__/find-gate.test.ts`; `app/campus-gate-walk.test.tsx`; `app/front-door.test.tsx`; on localhost ask as a Gmail account, approve as admin, and open `/find`.
  - **Rollout and undo:** the column is additive; undo by restoring the admin-only check on `/find`.
  - **Depends on:** 4.5.
- [ ] 5.2 Report milestone 3
  - **Goal:** his go-ahead to let people in.
  - **Inputs:** 5.1.
  - **Constraints:** none beyond the common ones.
  - **Acceptance criteria:** the report says who can now open Find and how a request is approved.
  - **Verify:** the founder replies.
  - **Depends on:** 5.1.

## 6. Milestone 4: publishing by link

- [ ] 6.1 Pasting a link adds an event
  - **Goal:** a quick way to publish to Loopd (`find-publish`: all).
  - **Inputs:** `design.md` D10; the linked-event reader behind `loop-group-event-links`; `lib/guarded-fetch.ts`; 2.4's matcher.
  - **Constraints:** tests first against saved pages; exactly one fetch per paste; no other page of the site is read.
  - **Acceptance criteria:** the spec's scenarios pass; `/find/admin` Events has a "Waiting" view with Approve and Hide.
  - **Verify:** `lib/__tests__/find-publish.test.ts`; paste one public Luma link on localhost.
  - **Depends on:** 5.2.

## 7. Milestone 5: clicks and the numbers

- [ ] 7.1 Counted clicks and the five numbers
  - **Goal:** to know whether it is used (`find-measure`: clicks, numbers).
  - **Inputs:** `design.md` D14; `app/deal/[slug]/you/[token]` for the redirect pattern.
  - **Constraints:** tests first; clicks, never opens; the redirect only ever goes to the stored link of a known event.
  - **Acceptance criteria:** the spec's scenarios pass; `/find/admin` Numbers shows the five, a dash when empty.
  - **Verify:** `lib/__tests__/find-measure.test.ts`; press "Open" on localhost and see the count rise.
  - **Rollout and undo:** migration adds `find_click`; undo by dropping it and pointing "Open" at the original link.
  - **Depends on:** 6.1.

## 8. Milestone 6: delivery

- [ ] 8.1 Mockup of the weekly email, then the founder's yes
  - **Goal:** the look of the email before it is built.
  - **Inputs:** `lib/campus/pact-mail.ts`; the founder's rule that emails follow Luma's invitation.
  - **Constraints:** white, type-led, date-tile rows, no logo.
  - **Acceptance criteria:** `public/demo/mockups-find-mail.html` shows the email on phone and laptop; the founder's pick is recorded in `design.md`.
  - **Verify:** the founder replies.
  - **Depends on:** 7.1.
- [ ] 8.2 The weekly email, approved before it is sent
  - **Goal:** the same selection, delivered (`find-delivery`: weekly email with followed hosts, nothing before approval, stopping).
  - **Inputs:** 8.1; `lib/email/resend.ts`; `lib/campus/intent-mail.ts` (`signed`, `readSigned`); the outbox pattern in `campus_intent_mail`.
  - **Constraints:** tests first; switch `FIND_MAIL_SENDING=on`; nothing leaves while a week is a draft; the email is off for a person until they turn it on.
  - **Acceptance criteria:** the spec's scenarios pass; admin has Drafts with preview, "Send a test to me" and Approve, and a sent history.
  - **Verify:** `lib/__tests__/find-mail.test.ts`; send a test to the admin's own address.
  - **Rollout and undo:** migration adds the draft and outbox tables; undo by unsetting the switch.
  - **Depends on:** 8.1.
- [ ] 8.3 A want that reaches its number
  - **Goal:** "enough people want this" reaches the founder and the people (`find-delivery`: reaches its number).
  - **Inputs:** 4.3; 8.2; the founder's answer to the open question on the number.
  - **Constraints:** tests first; one email per person per group of wants; no event is created.
  - **Acceptance criteria:** the spec's scenario passes; admin can set the number per group of wants.
  - **Verify:** `lib/__tests__/find-mail.test.ts` (ready cases).
  - **Depends on:** 8.2.
- [ ] 8.4 Final check and report
  - **Goal:** the change is ready to archive.
  - **Inputs:** every spec in this change.
  - **Constraints:** one production build, once, with no dev server running.
  - **Acceptance criteria:** every scenario has a passing test or a recorded hand check; the test questions have been rerun.
  - **Verify:** the affected test files, `npx tsc --noEmit`, then `npm run build` once.
  - **Depends on:** 8.3.
