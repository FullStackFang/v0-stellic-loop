## Why

Many clubs a new organizer would start already exist on their school's CampusGroups site. Without them on Loopd, a club can be started twice, and its real officers have to prove nothing to lead it. Split out of after-sign-in on 2026-12-17 to be backfilled once the first clubs (Ezra Ventures, the Cornell AI club) are ready to load; the approved mockup is the "Club already here" path of public/demo/mockups-after-sign-in.html.

## What Changes

- New: campus clubs. The admin adds a school's clubs by their CampusGroups links; each becomes a campus club with its name and public officer list. It is found by the start page's search.
- Taking the lead: an officer on the list, signed in with their school email, takes the lead at once. The first one creates the club's Loopd group as its owner; officers after them become its organizers. Every automatic match is listed for the admin, who can take it back (as claims are today).
- Anyone else on a club's page may ask to join (its leaders say yes) or ask to help run it (its leaders decide; when nobody leads it yet, the admin decides).
- A club starts with its officers only. CampusGroups does not show member lists publicly, so no member is added or messaged by the import.
- "What's your group called?" searches clubs and listed groups before it creates one.

## Capabilities

### New Capabilities
- `campus-clubs`: clubs added from CampusGroups, found before a group is started, led by their listed officers, joined or helped by anyone else.

### Modified Capabilities
- `group-start`: "One page starts a group" searches clubs already on Loopd before it creates one.
- `club-claim`: an approved claim gives the lead of the club's Loopd group.

## Impact

- One migration: `campus_club`, `campus_club_claim.club_id`, a `club` kind for join requests.
- `lib/campus/clubs.ts` (new), `app/c/admin` (add clubs by link), `/groups/new` (search first), `/groups/club/<id>` (new).
- Reuses `lib/campus/club-claim.ts`, `lib/emba/workspaces.ts`, `lib/emba/access-requests.ts`.
