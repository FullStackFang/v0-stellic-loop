## Context

Sign-in today ends in two places. `/groups/start` (organizer-hub, D6) sends anyone who runs a group to its Home and everyone else to `?else=` (`/` or `/groups`). `/` (`app/door.tsx`, `FrontDoor`) then sends a person with a campus to `/c/<campus>`, the admin to the first campus, someone on an official club's class list to its games, and everyone else to `/c/doodles`. Sign-up skips `/groups/start` and goes straight to `/`. Nothing looks at the groups a person belongs to without running them.

Clubs: `lib/campus/club-claim.ts` reads a club's public CampusGroups officer page, matches the signed-in person's name, and records a claim (`campus_club_claim`, approved, waiting or refused). A claim is not attached to any Loopd group; it only unlocks a step on Home and the claim-gated tools. Joining: `lib/emba/access-requests.ts` has join requests that a group's owners and organizers approve; `joinListedGroup` reaches a group listed on a campus.

The approved mockup is `public/demo/mockups-after-sign-in.html` (seven paths, including "Club already here").

## Goals / Non-Goals

**Goals:**
- One function decides where a signed-in person lands, used by every sign-in and sign-up path.
- A club pulled from CampusGroups is findable before anyone starts a duplicate, and its listed officers lead it the moment they arrive.
- Everyone else reaches a club by asking, never by making a second one.

**Non-Goals:**
- Reading CampusGroups member lists, or adding or messaging any member on import (not public; and nobody is contacted until a leader acts).
- Crawling a school's whole club directory. The admin adds clubs by link (one or many pasted at once); a crawler can come later.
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

### D5. Campus clubs are records until someone leads them
A club from CampusGroups is a row in a new table, not a Loopd group: `campus_club(id, campus_id, name, page, officers jsonb, read_at, org_id, loop_id, added_by, added_at)`, unique on `page`. Every Loopd group has an owner, and inventing an owner (or a system owner) for hundreds of clubs nobody has opened would break the access model. The Loopd group is made by `createWorkspace` when the first listed officer takes the lead, with that officer as owner; `org_id`/`loop_id` are then set, and the group is listed on the campus (find-my-groups listing) with the club's name. Alternative: pre-create groups owned by the admin. Rejected: the admin would appear as every club's owner and see every club's members.

### D6. Taking the lead reuses the claim
"Take the lead" runs the existing claim check (`claimClub`: school email, name on the officer list, first and last word match). An approved claim on a club with no group creates the group (D5); on a club that has one, it gives the claimant the organizer role there. Claims gain `club_id`. The admin's list of automatic approvals and the override stay as they are; taking a claim back also revokes the role it gave (never the group, which may have members by then).

### D7. Asking
On a club with a group: "Ask to join" is a membership request (`access-requests.ts`, new kind `club`), approved by its owners and organizers; "Ask to help run it" is a claim sent for review with `club_id`, shown to the group's owners and organizers beside join requests, and to the admin. On a club with no group: "Ask to help run it" goes to the admin (`askClubReview`, as today); "Ask to join" is kept and turns into a join request when the club gets a group, and the person is told so.

### D8. Search before start
`/groups/new` searches as the name is typed: campus clubs and listed groups at the person's campus (and every campus for the admin), by words in the name, at most three. Choosing one opens the club page `/groups/club/<id>` (D6, D7). "Start <name>" stays as the last line, so a group that is not a club is still one press away.

## Risks / Trade-offs

- [A name match is not identity] → as today: school email required, every automatic lead listed for the admin, and the admin's undo revokes the role.
- [CampusGroups markup changes] → the officer reader already returns "unreadable"; the admin box reports which links could not be read, and the club is kept without officers (nobody can take the lead until it is read again).
- [A person in many groups but leading none] → lands on `/groups`, not on any one group; the sort puts what waits on them first.
- [The no-group page replaces the games landing] → the games stay on the page; the founder approved this in the mockup.

## Migration Plan

One migration: `campus_club`, `campus_club_claim.club_id` (nullable), and the `club` kind for join requests. Pasted for the founder to run (one database: it is live everywhere at once). Code reads `campus_club` only when the table exists (the quiet-without-columns pattern), so deploy order does not matter. Rollback: the landing function falls back to today's order when the flag `LOOP_AFTER_SIGN_IN=off` is set.

## Open Questions

- Should a club's events from its CampusGroups feed attach to its Loopd group when it is made? (Proposed: yes, by host name; separate task, can follow.)
- The admin box takes links one per line; a school-wide directory crawl is left for later.
