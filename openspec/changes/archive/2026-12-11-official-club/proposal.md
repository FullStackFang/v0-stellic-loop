## Why

The EMBA NYC 2027 class is on Loopd only as 60 contacts tagged `cohort = 'emba-nyc-2027'`. It is not a group, so nobody can find it, and Who's close, the class's get-to-know-you game at `/c/close`, has no link anywhere. The founder wants the class to be an **official club**: a group that is marked as official, has its own games, and can be reached from the bar. Today a club and a group someone started with friends look the same. Mockup approved 2026-12-10: `public/demo/mockups-official-club.html`.

## What Changes

- **An official club is a group with a mark.** It must be a top-level group, and only the admin can mark one official. A club may carry a class list (a cohort), and everyone on that list is placed in it.
- **Make the class a club.** On the admin directory, one press turns a cohort into an official club. It starts the group, places every contact on the list in it, and marks it.
- **Joining.** A classmate placed in an official club joins with one press, with no wait for an organizer. Being placed still does not join anyone by itself.
- **The bar.** For a person in an official club, or placed in one, the top bar shows the club as a dark pill before "Claim your club": its picture, its name and the seal. Someone in two or more clubs sees the one they opened last with "+n", and the pill opens a short list. On a phone the pill sits beside the menu.
- **The club's head.** Under the club's name, the group head shows an "Official club" seal and adds a **Games** section at the end, in dark. Games is also the last button in the phone's bottom bar. A plain group has neither.
- **Games page** at `/groups/<namespace>/games`. It holds the Who's close ticket, plus a "Groups in this club" row with the groups inside the club and "Start a group in the club".
- **Who's close is per club.** It plays with the club's placed contacts instead of the cohort tag. A classmate answers only about people in the same club. The organizer's version takes a club. `/c/close` sends a classmate to their club's Games page.
- **Not in this change:** the "Would you go" and "This or that" games shown in the mockup, a picker for the club picture, and taking the mark back from the club's own page (the admin's directory does that).

## Capabilities

### New Capabilities
- `official-club`: what makes a group an official club, who marks it, making a club from a class list, joining when placed, the club pill in the bar, and the seal and Games section in the group head.
- `club-games`: the club's Games page, who may open it, Who's close played on a club's members, and the "Groups in this club" row.

### Modified Capabilities

(none: the group head, the group tree and joining keep their rules for plain groups; an official club only adds to them)

## Impact

- Database (one migration, additive): `group_official` (org, group, cohort, who marked it, when).
- New `lib/clubs/` (the mark, making a club, the viewer's clubs, joining when placed); `lib/people/close-game.ts` reads a club instead of a cohort; `app/c/close/actions.ts` checks both people are in the same club.
- `components/campus/top-bar.tsx` and `app/groups/bar.tsx`, and the campus screen's bar, get the club pill; `app/groups/suite-nav.tsx` gets the seal and the `games` section; new `app/groups/[namespace]/games/` page; `/c/close` redirects; `/c/admin/close` takes a club; `/c/admin/directory` gets "Make it a club" and "Take the mark back".
- Placing contacts uses the people-graph tables (`group_contact`), which must already be there.
