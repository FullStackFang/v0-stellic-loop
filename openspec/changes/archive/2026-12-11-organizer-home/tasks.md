## 1. Find out first

- [x] 1.1 Read `team-events.ts`, `team-interest.ts`, `team-ideas.ts`, `access-requests.ts` and `team-asks.ts` for the rows each number and check reads. Read how the new-event form takes a title from its address.
- [x] 1.2 Read the Next docs in `node_modules/next/dist/docs/` for redirects and the pieces the page uses.

## 2. Numbers and lists (`lib/home/`)

- [x] 2.1 Tests first, on PGlite: each of the four numbers, with its absent case; weeks running with and without a gap; came back.
- [x] 2.2 `homeNumbers`.
- [x] 2.3 Tests first: each Needs-you check, the order, the cap of five, nothing.
- [x] 2.4 `needsYou`.
- [x] 2.5 Tests first: ideas with counts; phrases at two and at three; a non-member not counted; no name in the output; the cap of five.
- [x] 2.6 `membersWant`.
- [x] 2.7 Tests first, then `setupSteps`.
- [x] 2.8 Tests first, then `weekNote` (pure): states only what is in its input.

## 3. The page

- [x] 3.1 `app/groups/[namespace]/home/page.tsx` and the inner-group twin, to match `public/demo/mockups-group-suite.html` sections 1 (the steps strip) and 3, in the look of `app/groups/campus-look.css`. The announcement form as its last panel.
- [x] 3.2 Redirect `/organize` to `/home`; Home, Money and Tools links in the team page's More menu for owners and organizers; "Plan it" fills the New event form's name and tag.
- [x] 3.3 Page tests: organizer, member, a new group, nothing needs you, before the migrations.

## 4. Pro and the model note

- [x] 4.1 Migration 20261201140000: `group_pro_ask`, `group_week_note`, and `group_pro` (a row marks a group on Pro). SQL pasted to the founder.
- [x] 4.2 Tests first, then "Get Pro" on Home. Not done: the line on the admin page; the asks are read with SQL for now.
- [x] 4.3 Read `node_modules/ai/docs/` and the gateway's model list. The note is written the first time a Pro group's Home is opened in a week (no Monday run), behind `LOOP_HOME_NOTE_MODEL`, with tests that the caller is never reached when off and that what is sent holds no name or id. The model itself has never been called.
- [ ] 4.4 Ask the founder for a yes, with the cost for the pilot groups, before switching it on.

## 5. Land

- [x] 5.1 Affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [ ] 5.2 One production build, with no dev server running. Commit on local main (no push).
