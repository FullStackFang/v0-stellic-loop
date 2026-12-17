## Context

Sign-in today ends in two places. `/groups/start` (organizer-hub, D6) sends anyone who runs a group to its Home and everyone else to `?else=` (`/` or `/groups`). `/` (`app/door.tsx`, `FrontDoor`) then sends a person with a campus to `/c/<campus>`, the admin to the first campus, someone on an official club's class list to its games, and everyone else to `/c/doodles`. Sign-up skips `/groups/start` and goes straight to `/`. Nothing looks at the groups a person belongs to without running them.

Clubs that already exist on CampusGroups are handled in openspec/changes/campus-clubs.

The approved mockup is `public/demo/mockups-after-sign-in.html` (seven paths, including "Club already here").

## Goals / Non-Goals

**Goals:**
- One function decides where a signed-in person lands, used by every sign-in and sign-up path.

**Non-Goals:**
- Clubs from CampusGroups: moved to openspec/changes/campus-clubs.
- Changing the campus screen, Home, or the group head (`SuiteHead`).

## Decisions

### D1. One landing function
`lib/home/landing.ts` grows from "organizer or `otherwise`" to the full order, first match wins:
1. a destination carried by the sign-in link (unchanged);
2. came from "Start your group" (`?then=start`) → `/groups/new`, even for someone who already runs a group: they pressed it to start another;
3. runs a group → that group's Home (last opened, else first) (unchanged);
4. a member of exactly one group → that group (`/groups/<handle>/team`);
5. a member of more than one → `/groups`;
6. has a campus → `/c/<campus>` (and the admin and class-list rules as today);
7. otherwise → `/groups` (which shows the no-group page).
Only `/groups/start` calls it: it is the one hop after sign-in. The sign-in card's fallback for sign-up now goes through it too (and the campus shell's provider), so sign-in and sign-up land alike. `FrontDoor` is unchanged: `/` opened by a signed-in person later (the logo, a bookmark) still goes to their campus, and step 6 hands such a person to it. "One group" counts top-level groups only, so a cohort member who reaches its team groups still lands on the cohort. Alternative considered: deciding in `proxy.ts` before the page renders. Rejected: it needs the database (memberships), which the proxy does not reach.

### D2. "Start your group" carries its intent
The landing's "Start your group" links to `/sign-in?then=start`. The sign-in page reads `then` to word itself ("Start your group" vs "Welcome back") and passes it to `/groups/start?then=start`. Only the value `start` is accepted; anything else is ignored. A signed-in person pressing it goes straight to `/groups/new`.

### D3. Members open on what waits on them
A member lands on their group's Team page, whose first tab, This week, already marks each thing that needs them ("2 need you"), with the bar's On you counter holding the list and its buttons on every group page. A second strip of the same rows above the page was dropped while building: it would be a second place meaning the same thing (one meaning per surface). `/groups` puts first each top-level group (with what is inside it) where anything waits on the person, and says "N on you" on the row; the counts come from the bar's own read (`onYouRead`, shared within the page view), so no extra query is made. `onYouView` needs no campus.

### D4. The no-group page lives on `/groups`
A signed-in person with no group and no invitation sees, on `/groups`, "You're not in a group yet": Start your group (to `/groups/new`), Waiting for an invite (it arrives by email), and the games (`/c/doodles`) one row down. This replaces landing on the games for anyone without a school (memory: loop-any-email-signs-up); the games stay one tap away.

## Risks / Trade-offs

- [A person in many groups but leading none] → lands on `/groups`, not on any one group; the sort puts what waits on them first.
- [The no-group page replaces the games landing] → the games stay on the page; the founder approved this in the mockup.

## Migration Plan

No migration. Code only; nothing to run.

## Open Questions

- Clubs that already exist on CampusGroups (the "Club already here" path of the mockup) moved to openspec/changes/campus-clubs, to be backfilled once there are clubs to load. Until then an organizer starts their club through Start your group.
