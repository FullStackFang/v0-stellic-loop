## 1. Schema

- [x] 1.1 The draft `20261210100000_class_directory.sql` had already run (empty tables): keep the file; the new migration moves any rows into `contact` / `contact_tie` and drops the draft tables
- [x] 1.2 Write `20261211100000_people_graph.sql`: `contact`, `contact_tie`, `group_contact`, `group_profile` (stated-key CHECK), views `person_tie_v` and `open_condition_v` (Go with N and deal arms only); RLS on, grants revoked, safe to run twice, rollback in the header
- [x] 1.3 Regenerate the class-list SQL for `contact` (60 rows, `cohort = 'emba-nyc-2027'`, `source = 'directory'`, upsert keeps pull, note, ties, placements); keep it out of git
- [x] 1.4 Backfill statement: one contact per distinct `deal_pledge.email`, `source = 'pledge'`

## 2. People: contacts and ties

- [x] 2.1 Move `lib/directory/` to `lib/people/contacts.ts`: `peopleReady`, `contacts(cohort)`, `setPull`, `setNote`, `callName`, keyed by contact id
- [x] 2.2 `lib/people/ties.ts`: `setTie` / `tiesOf` on `contact_tie`; `tieView(contactId)` reading `person_tie_v`
- [x] 2.3 Tests: one contact per email across directory and pledge; class list run twice keeps marks; tie set from either side is one row; nightly `campus_tie` rebuild leaves stated ties alone

## 3. Linking on sign-in

- [x] 3.1 In the viewer path (`lib/campus/session.ts`), link an unlinked contact whose email equals the verified sign-in email, once
- [x] 3.2 Refuse a second account proving an already linked email (kept with the first; not logged)
- [x] 3.3 Tests: verified email links; typed pledge email does not; second account refused

## 4. Group roster

- [x] 4.1 `lib/people/roster.ts`: `place(contact, group, role)`, `unplace`, `roster(group)` = members ∪ placed, labelled, one row per person
- [x] 4.2 Tests: placing a contact with no account; placement grants no membership or access after sign-in; joined + placed shows once

## 5. Group profile

- [x] 5.1 `lib/people/group-profile.ts`: zod schema for every field (stated shapes from the design table), `saveStated`, `profile(group)` returning stated + derived with the stated one first
- [x] 5.2 `deriveProfile(group)`: cadence, usual size, usual days and times, places, budget, threshold, leads, health from the group's wants → plans → outings, with counts and floors
- [x] 5.3 Add a derive step for every group with activity to `/api/cron/daily`
- [x] 5.4 Tests: empty group has every field empty; weekly Thursday example derives weekly 19:00 on 5 outings; 2 outings leaves cadence empty; bad stated cadence refused; disagreement returns both

## 6. Agent context

- [x] 6.1 `lib/people/context.ts`: `personContext(contactId)` and `groupContext(orgId, loopId)` with caps (ties 15, plans 10, outings 10, roster 200) and a `source` on every fact
- [x] 6.2 `openConditions(planKey | contactId)` reading `open_condition_v`
- [x] 6.3 Tests: person read labels every fact; group read caps a 400-person roster and says so; Go with 4 under $20 gives two condition rows
- [x] 6.4 Check by grep that no member page, `lib/emba/mcp.ts` or campus assistant tool imports `lib/people/context` or reads pull, note, `contact_tie` or `group_contact`

## 7. Field-test data

- [x] 7.1 Migration adds `stated_condition`, `assignment`, `turnout_forecast`, `deal_checkin`, views `assignment_v`, `attendance_v`, `research_row_v`
- [x] 7.2 `lib/people/research.ts`: `planKey` helpers; `recordCondition` / `answerCondition`; `assign(experiment, unit, arms, stratum)` behind `RESEARCH_ON`; `freezeForecasts(now)`
- [x] 7.3 Nightly + event-day hourly step: `freezeForecasts`
- [x] 7.4a Organizer tap list at the door (`/c/admin/directory?tab=door`) writing `deal_checkin`
- [ ] 7.4b Door QR (`/deal/[slug]/door`): student-facing, needs a mockup and the founder's yes first
- [x] 7.5 Outcome measures (formation, attendance per interested person, second meeting, came back) in `deriveProfile`
- [x] 7.6 Research CSV at `/c/admin/directory?tab=research`, contact ids only
- [x] 7.7 Tests: correction keeps both versions; arm drawn once and refused when off; forecast written once before start; deal QR check-in appears in attendance; lapsed plan counts in formation; export has no names or emails

## 8. Directory page

- [x] 8.1 Repoint `/c/admin/directory` to `lib/people` (contact ids in the URL, not emails)
- [x] 8.2 Person card: Groups pills and a "Place in a group" picker
- [x] 8.3 Group view (`?group=`): labelled roster with place / remove, the stated profile form, the derived values beside it with their counts
- [x] 8.4 One press to make the class group "EMBA NYC 2027" and place all 60 (if open question 1 is a yes)
- [ ] 8.5 Look at it at 1280×800 and 390×844 signed in as the admin (the test browser has no admin session); page tests for admin-only and the not-ready message *(Page tests done 2026-12-11 in app/c/admin/directory/directory-page.test.tsx; the look at both widths is left.)*

## 9. Privacy and removal

- [ ] 9.1 `/remove-me` deletes the contact for an email, only after a link sent to that address is pressed (needs the confirm-link flow; today the page takes a Luma profile only)
- [ ] 9.2 (wording to the founder first) Privacy page: one paragraph on the class directory and that the admin's marks are never shown to members

## 11. Photos and LinkedIn (D16)

- [x] 11.1 Migration 20261211120000_contact_linkedin_photo.sql: `contact.linkedin` (unique), `contact_photo`, copy LinkedIn from `campus_linkedin`
- [x] 11.2 `scripts/people-import.mjs`: people and headshots from the directory PDF to SQL outside the repo (60 people, 60 photos)
- [x] 11.3 Set one LinkedIn, paste many; photo route for the admin only; faces (photo or animal) on the list, card and ties; job and title off the page, kept in the data
- [ ] 11.4 (mockup first) "Use my directory photo" in the avatar picker

## 12. Ties with direction (D17)

- [x] 12.1 Migration 20261212100000_tie_direction.sql: `contact_tie_mark`, `tie_evidence_v`, `tie_level_v`, carry `contact_tie` over, `person_tie_v` from marks
- [x] 12.2 `setTie` with a direction, `pairsOf`, `tieTable`; person and group reads on the directed table
- [x] 12.3 People tab: Name / Chat / Comes for, the follow row, "Out together N×"
- [ ] 12.4 "I'm in if" evidence branches (with the im-in-if change; needs the named contact on the pact)
- [ ] 12.5 An event read (`eventContext`) for one plan's invitees
- [x] 12.6 (mockup first; A picked, built as the Tie map tab, D18) The organizer's map: who to ask first, new faces to introduce
- [x] 12.7 Who's close tab: the organizer drags classmates into Close and Hang out for one person at a time (D19)
- [x] 12.8 Who's close phone game, organizer (/c/admin/close) and classmate (/c/close), styles mixed at random (D20)

## 10. Hand-over

- [x] 10.1 Run only the affected tests, `tsc` on the changed files, eslint on `lib/people` and `app/c/admin/directory`
- [ ] 10.2 Paste the migration SQL and the class-list SQL path in the reply; commit on local main after the founder's yes; no push
