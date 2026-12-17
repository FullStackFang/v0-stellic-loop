## 1. Campus clubs

- [ ] 1.1 Migration: `campus_club`, `campus_club_claim.club_id`, the `club` kind for join requests (design D5, D7); code quiet until it has run
- [ ] 1.2 `lib/campus/clubs.ts`: add clubs by links (reusing `clubLink`, `readOfficers`), read again on repeat, report unreadable ones; admin only
- [ ] 1.3 Admin box in `app/c/admin` to paste links, listing what was added and what could not be read
- [ ] 1.4 Search for "What's your group called?": clubs and listed groups at the campus by shared words, at most three
- [ ] 1.5 `/groups/new` shows the matches above "Start <name>"; choosing one opens `/groups/club/<id>`
- [ ] 1.6 Club page `/groups/club/<id>`: officers with "That's you" / "On Loopd", and Take the lead or the two asks
- [ ] 1.7 Take the lead: approved claim → `createWorkspace` with the officer as owner and list the group on the campus, or organizer role when the group exists; land on Home
- [ ] 1.8 Asks: join request (led club), kept join that becomes a request when the group is made (unled club), help request to leaders or the admin
- [ ] 1.9 Admin take-back revokes the role, never the group
- [ ] 1.10 Tests for each scenario in `specs/campus-clubs/spec.md`

## 2. Finish

- [ ] 2.1 Affected tests, eslint, tsc; look at each path against the mockup at 1440 and 390
- [ ] 2.2 Paste the migration SQL for the founder; commit only these files on main
