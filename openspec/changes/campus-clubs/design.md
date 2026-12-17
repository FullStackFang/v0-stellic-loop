## Context

Split out of openspec/changes/after-sign-in on 2026-12-17: the founder chose to ship where people land first and backfill clubs later ("we can backfill that"). The approved mockup is the "Club already here" path of public/demo/mockups-after-sign-in.html. When this is picked up, the first clubs are Ezra Ventures and the Cornell AI club; neither is on Loopd today.

What exists: lib/campus/club-claim.ts reads a club's public CampusGroups officer page and records a claim (campus_club_claim), not attached to any group; lib/emba/access-requests.ts has join requests decided by a group's owners and organizers.

## Goals / Non-Goals

**Goals:** a club pulled from CampusGroups is found before anyone starts a duplicate; its listed officers lead it at once; everyone else asks.

**Non-Goals:** reading member lists or messaging anyone on import; crawling a school's whole directory.

## Decisions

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

## Migration Plan

One migration: `campus_club`, `campus_club_claim.club_id` (nullable), and the `club` kind for join requests. Pasted for the founder to run (one database: it is live everywhere at once). Code reads `campus_club` only when the table exists (the quiet-without-columns pattern), so deploy order does not matter.

## Open Questions

- Should a club's CampusGroups events attach to its Loopd group when it is made? (Proposed: yes, by host name.)
- Seed the first two clubs by SQL, or build the admin box first?
