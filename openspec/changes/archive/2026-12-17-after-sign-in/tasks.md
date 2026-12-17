## 1. Where a person lands

- [x] 1.1 Extend `lib/home/landing.ts` to the full order of design D1 (link destination, runs a group, `then=start`, one group, several, campus, else `/groups`), with a test per case in `lib/__tests__/`
- [x] 1.2 `/groups/start` uses it (FrontDoor unchanged, design D1); the sign-in card's sign-up fallback goes through `/groups/start` (`components/campus/door-sign-in.tsx`)
- [x] 1.3 Accept only `then=start` from the address; a test that any other value is ignored
- [x] 1.4 Update `app/front-door.test.tsx` and `app/campus-door.test.tsx` for the new order

## 2. Sign-in for organizers

- [x] 2.1 Landing's "Start your group" links to `/sign-in?then=start`; signed in, it goes to `/groups/new`
- [x] 2.2 `/sign-in` headed "Start your group" or "Welcome back", Google and Email on one line (LinkedIn stays off, as the card already keeps it), the free-for-organizers card; the ticket leaves this page (`DoorPage` kept, unused, until the founder says)
- [x] 2.3 Tests: the heading follows `then`, and `then` reaches `/groups/start`

## 3. Members open on what waits on them

- [x] 3.1 Factor the per-group rows out of `onYouView` (`lib/campus/on-you.ts`) so they work without a campus
- [x] 3.2 Dropped: Team's This week and the bar's On you already show it (design D3)
- [x] 3.3 `/groups` sorts groups with something waiting first
- [x] 3.4 Tests for the strip (vote waiting, nothing waiting) and the sort

## 4. Not in a group yet

- [x] 4.1 On `/groups`, "You're not in a group yet" with Start, Waiting for an invite, and the games one row down, for a person in no group, with no invitation and no campus
- [x] 4.2 Test: Gmail sign-up with no group sees it; once added to a group, lands on the group

## 5. Finish

- [x] 5.1 Affected tests only, `npx vitest run <files> --maxWorkers=3`; eslint and `tsc --noEmit` on changed files
- [ ] 5.2 (Founder) Look at each path in the browser against `public/demo/mockups-after-sign-in.html`, at 1440 and 390
- [x] 5.3 No migration; commit only these files on main (no build: another session's dev server is running)
