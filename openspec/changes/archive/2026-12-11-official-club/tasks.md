## 1. The mark

- [x] 1.1 Migration `supabase/migrations/20261215100000_official_club.sql` (20261212100000 was taken by tie_direction): `group_official(org_id, loop_id, cohort, marked_by, marked_at)`, pk (org_id, loop_id), fk to `emba_loop`, unique cohort where not null, RLS on with access revoked from public, anon and authenticated; additive and safe to run twice; rollback line at the top
- [x] 1.2 `lib/clubs/official.ts`: `markClub` (admin only; refuses an inner group), `unmarkClub`, `isOfficial(scope)`; tests for an inner group refused, a non-admin refused, and unmarking leaving members and placements
- [x] 1.3 `makeClub(cohort, name, namespace)`: start the group with `createWorkspace`, place the cohort's contacts, mark it, all in one transaction; a second press places only new contacts; tests for first press, second press and rollback on failure

## 2. Your clubs and joining

- [x] 2.1 `myClubs(q, personId)`: official clubs where the person has a live role or a placed linked contact, with namespace, name, picture and member flag, ordered by the `loopd-club` cookie, then name; empty when the table is missing; tests
- [x] 2.2 `joinClub(scope)` server action: only for a placed, linked person with no role; inserts a member `emba_role`; tests for placed (joins), not placed (refused), and already a member (no change)
- [x] 2.3 Club pages let a placed classmate who has not joined see the head and a "Join the club" pill in place of the page body

## 3. The bar

- [x] 3.1 `TopBar` `club` prop: dark pill (picture, name, seal) before "Claim your club"; "+n" with a list popover for two or more clubs (closes on Escape and on an outside press); short name and placement beside the menu on a phone; no pill when there is no club
- [x] 3.2 Pass `club` from the campus screen's bar and from `app/groups/bar.tsx`, read with `myClubs`
- [x] 3.3 Club pages write the `loopd-club` cookie
- [x] 3.4 Tests: no club means the bar is unchanged; one club shows a pill with the right href; two clubs show "+1" and the list

## 4. The head

- [x] 4.1 `SuiteHead`: `official` prop draws the "Official club" seal pill under the name; `games` page in `SuitePage`, a dark Games section after Tools with its phone icon, shown only when official
- [x] 4.2 Every top-level group page passes `official` from `isOfficial`; inner groups never do
- [x] 4.3 Tests: the seal and Games show on a club and are missing on a plain group and on a group inside the club

## 5. Games page and Who's close per club

- [x] 5.1 `gameDeck(q, club, asker)` reads the club's placed contacts and only the club's inner groups; update the organizer and member callers; update `lib/__tests__/people-graph.test.ts`
- [x] 5.2 `sayAction(club, a, b, level)`: `a` is the viewer's own contact, both placed in the club; a test refusing a person outside the club
- [x] 5.3 `app/groups/[namespace]/games/page.tsx`: gate (official top-level only; member or placed), Who's close ticket (face strip, splat, line, "2 min · n played", Play, or "Join the club", or "Not enough classmates yet"), "Groups in this club" row with "Start a group in the club"
- [x] 5.4 `app/groups/[namespace]/games/close/page.tsx`: `CloseGame` under the club's head
- [x] 5.5 "Start a group in the club" opens `/groups/new` with the club picked as the parent (check what the new-group form accepts; add a `parent` query if it has none)
- [x] 5.6 `/c/close` redirects to the first club's Games page; `/c/admin/close?club=` picks the club
- [x] 5.7 Styles in the campus tokens from `public/demo/mockups-official-club.html`; no emoji, no dashed lines, a pill on every clickable thing

## 6. Admin

- [x] 6.1 `/c/admin/directory`: "Make it a club" on the cohort (name and namespace prefilled, from the cohort label); once made, a link to the club instead
- [x] 6.2 Groups tab: "Mark official" on a top-level group and "Take the mark back" on a club

## 7. Check and land

- [x] 7.1 Run only the affected tests (`vitest --maxWorkers=3`, stderr to the scratchpad) and `tsc --noEmit`
- [x] 7.2 Apply the migration, make the EMBA NYC 2027 club, and check it on localhost as the admin and as a classmate, on a laptop and a phone width: the pill, the seal, Games, Join, Play
- [x] 7.3 Commit on main only the files this change touched
