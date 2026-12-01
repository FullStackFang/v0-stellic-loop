## 1. Find out first

- [x] 1.1 Read how a join link admits (`open-join` spec and its code) and how `tap.ts` makes and spends a code, so the group Join reuses both.
- [x] 1.2 Read how a group's events are stored, to find "its next event".
- [x] 1.3 Read how a connection's allowed tools are recorded, to see where a one-tool free connection fits (D9). If it does not fit cleanly, stop and tell the founder before building D9.

## 2. Database

- [x] 2.1 Migration: `campus_group_listing` and `campus_person_interest`, row-level security on, no public grants, the new tap kinds. Paste the SQL in the reply for the founder to run.
- [x] 2.2 A check that both tables are there, used by every new path (D11).

## 3. Listing a group

- [x] 3.1 Tests first: owner and organizer may list and unlist; a member may not; only on their own campus; the line gives words.
- [x] 3.2 The functions, and the switch with its one line on the group's settings page, in the look that page has.

## 4. Matching (`lib/campus/groups-found.ts`)

- [x] 4.1 Tests first, on PGlite: listed only; campus only; fit above 0 required; known members add and are named; strangers never named; already in; at most six; the best event row; no row when nothing fits; the input shape.
- [x] 4.2 `groupsFound(db, person, campus, phrases)` reusing `fit`, the word table and `knownTo`.
- [x] 4.3 The intent rows behind a check that the intent tables exist; a test for both cases.

## 5. The tool, the taps and the card

- [x] 5.1 Tests first: six tools listed; the description's instructions; refusals; no membership without a press; press admits by the group's mode; a used code does nothing; Keep stores and replaces; nothing stored without it; arguments absent from the request log.
- [x] 5.2 `find_groups` in `lib/campus/assistant.ts`; `group_join` and `interest_keep` in `lib/campus/tap.ts`.
- [x] 5.3 The groups card, the "You're in" card and the Keep card in `lib/campus/assistant-card.ts`, to match `public/demo/mockups-find-my-groups.html`.
- [x] 5.4 Kept phrases on the account page with a Clear pill.

## 6. Free

- [x] 6.1 Tests first: a free-plan person connects for this tool; the other five answer with the Ink+ line and do nothing.
- [x] 6.2 The free connection on the connections page and its guard.

## 7. The copy-and-paste page

- [x] 7.1 `/c/find`: the two steps, the prompt text, the result list with Join and Keep; signed-out behaviour. Read the Next docs in `node_modules/next/dist/docs/` first.
- [x] 7.2 A page test for signed in, signed out and nothing found.

## 8. Check and land

- [x] 8.1 Run only the affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [ ] 8.2 Connect a real assistant on localhost and walk the mockup's three moments.
- [ ] 8.3 One production build, with no dev server running. Commit on local main (no push).
- [ ] 8.4 (Founder) Run the SQL; list the pilot groups.
