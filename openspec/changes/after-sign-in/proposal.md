## Why

The signed-out front page now sells Loopd to organizers (components/Landing.tsx), but what happens after sign-in was built for the student campus: a new organizer who presses "Start your group" lands on a campus screen or the games, a member of an ordinary group lands on the games and never sees their group, and nothing stops a second copy of a club that already exists. The founder approved the paths in `public/demo/mockups-after-sign-in.html` on 2026-12-17, including clubs that already exist because Loopd pulls them from CampusGroups and gives their officers the lead.

## What Changes

- After sign-in, each person goes to where a group needs them: an organizer to Home (unchanged), a member of one group to that group, a member of several to their groups with the one waiting on them on top, a student with no group to their campus (unchanged), and someone with no group and no school email to a new "You're not in a group yet" page (start a group, open your invite, or the games one row down). **BREAKING** for the last case: they no longer land on the games.
- "Start your group" carries the person through sign-up to the start page, which searches before it creates: clubs already on Loopd are offered first, and starting a new one is the last line.
- The sign-in screen speaks to organizers ("Start your group" when they came to start one, "Welcome back" otherwise) in place of the student ticket. The front page for signed-out visitors is the landing page (already built).
- New: campus clubs. The admin adds a school's clubs by their CampusGroups links; each becomes a campus club with its name and public officer list. It is found by the start page's search.
- Taking the lead: an officer on the list, signed in with their school email, takes the lead at once. The first one creates the club's Loopd group as its owner; officers after them become its organizers. Every automatic match is listed for the admin, who can take it back (as claims are today).
- Anyone else on a club's page may ask to join (its leaders say yes) or ask to help run it (its leaders decide; when nobody leads it yet, the admin decides).
- A club starts with its officers only. CampusGroups does not show member lists publicly, so no member is added or messaged by the import.

## Capabilities

### New Capabilities
- `after-sign-in`: where a person lands after signing in, by what they run, belong to and which school they are at; the no-group page.
- `campus-clubs`: clubs added from CampusGroups, found before a group is started, led by their listed officers, joined or helped by anyone else.

### Modified Capabilities
- `organizer-hub`: "Organizers start on Home" no longer leaves everyone else where they landed before; the other cases move to `after-sign-in`.
- `campus-sign-in`: "One sign-in door" changes: `/` shows the landing page to signed-out visitors, and the sign-in screen addresses organizers.
- `group-start`: "One page starts a group" searches clubs already on Loopd before it creates one.
- `club-claim`: an approved claim gives the lead of the club's Loopd group, and a request to help run a club that has leaders goes to them first.

## Impact

- Routing: `app/door.tsx` (FrontDoor), `app/groups/start/route.ts`, `lib/home/landing.ts`, the sign-in card's redirect (`components/campus/door-sign-in.tsx`).
- Pages: `/sign-in` (organizer-first), `/groups` (no-group state, sorted by what waits on you), `/groups/new` (search first), a club page `/groups/club/<id>` for a club nobody leads yet.
- Data: one migration, `campus_club` (campus, name, CampusGroups page, officers read, the Loopd group once led). Claims gain the club they are for.
- Admin: a box in `app/c/admin` to add clubs by link.
- Reuses: `lib/campus/club-claim.ts` (link and officer reading, name matching), `lib/emba/workspaces.ts` (createWorkspace), `lib/emba/access-requests.ts` (join requests), the campus group listing.
- Tests: the front-door, campus-door, claim, group-start and groups-page tests that cover these.
