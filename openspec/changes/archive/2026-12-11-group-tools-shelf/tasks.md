## 1. Find out first

- [x] 1.1 Read `lib/guarded-fetch.ts`, `lib/emba/add-member.ts`, `lib/emba/access-requests.ts` (join links), `lib/emba/team-calendar.ts` (the feed address), `lib/emba/announcements.ts` and where an event is added and where it reaches its number, to find the three moments Discord posts on.
- [x] 1.2 Read the Next docs in `node_modules/next/dist/docs/` for route handlers and the pieces the page uses.

## 2. Database

- [x] 2.1 Migration: `group_tool`, row-level security on, no public grants. Paste the SQL in the reply for the founder to run.
- [x] 2.2 `toolsReady` check (D9).

## 3. Discord (`lib/tools/discord.ts`)

- [x] 3.1 Tests first, with the fetch stubbed: only Discord's webhook path accepted; saved only after a test post; the three moments post once each; no member's name, email or dues in any post; three failures stop it; a failed post never fails the event.
- [x] 3.2 `connectDiscord`, `disconnectDiscord`, `postToDiscord`, and the three call sites.

## 4. Sheet (`lib/tools/sheet.ts`, `app/api/sheet/[token]/route.ts`)

- [x] 4.1 Tests first: owners and organizers only; the rows; dues columns when dues exist; followers and leavers absent; unknown token returns nothing; replacing stops the old one; CSV escaping of names with commas, quotes and a leading `=`.
- [x] 4.2 `makeSheetAddress`, `sheetRows`, the route.

## 5. Roster and WhatsApp

- [x] 5.1 Tests first: emails found in CSV and loose text; names beside them; those already in left out; the cap of 200; nobody added before confirm.
- [x] 5.2 `readRoster` (pure) and `addRoster`.
- [x] 5.3 `inviteMessage` and `eventMessage` (pure), with tests.

## 6. The page

- [x] 6.1 `lib/tools/shelf.ts` and `app/groups/[namespace]/tools/page.tsx` with the inner-group twin, to match `public/demo/mockups-group-suite.html` section 4 in the look of `app/groups/campus-look.css`. `app/groups/tools-actions.ts`.
- [x] 6.2 A Tools link in the group's bar for owners and organizers.
- [x] 6.3 Page tests: organizer, member, each tile's state, before the migration.

## 7. Land

- [x] 7.1 Affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [ ] 7.2 Connect a real Discord test channel and a real Google Sheet on localhost.
- [ ] 7.3 One production build, with no dev server running. Commit on local main (no push).
