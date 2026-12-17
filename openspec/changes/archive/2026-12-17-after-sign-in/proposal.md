## Why

The signed-out front page now sells Loopd to organizers (components/Landing.tsx), but what happens after sign-in was built for the student campus: a new organizer who presses "Start your group" lands on a campus screen or the games, a member of an ordinary group lands on the games and never sees their group. The founder approved the paths in `public/demo/mockups-after-sign-in.html` on 2026-12-17, ; the clubs-from-CampusGroups part of it is split out to openspec/changes/campus-clubs.

## What Changes

- After sign-in, each person goes to where a group needs them: an organizer to Home (unchanged), a member of one group to that group, a member of several to their groups with the one waiting on them on top, a student with no group to their campus (unchanged), and someone with no group and no school email to a new "You're not in a group yet" page (start a group, open your invite, or the games one row down). **BREAKING** for the last case: they no longer land on the games.
- "Start your group" carries the person through sign-up to the start page ("What's your group called?").
- The sign-in screen speaks to organizers ("Start your group" when they came to start one, "Welcome back" otherwise) in place of the student ticket. The front page for signed-out visitors is the landing page (already built).
- Clubs that already exist on CampusGroups are split out to openspec/changes/campus-clubs, to be backfilled later.

## Capabilities

### New Capabilities
- `after-sign-in`: where a person lands after signing in, by what they run, belong to and which school they are at; the no-group page.

### Modified Capabilities
- `organizer-hub`: "Organizers start on Home" no longer leaves everyone else where they landed before; the other cases move to `after-sign-in`.
- `campus-sign-in`: "One sign-in door" changes: `/` shows the landing page to signed-out visitors, and the sign-in screen addresses organizers.

## Impact

- Routing: `lib/home/landing.ts`, `app/groups/start/route.ts`, the sign-in card's redirects (`components/campus/door-sign-in.tsx`, `components/campus/shell.tsx`).
- Pages: `/sign-in` (organizer-first, `components/SignInDoor.tsx`), `/groups` (no-group state, waiting first), the landing page's Start links.
- No migration.
