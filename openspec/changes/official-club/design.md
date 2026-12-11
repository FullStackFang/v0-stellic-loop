## Context

- **A group** is an `emba_organization` with a root `emba_loop`. It lives at `/groups/<namespace>`, and groups inside it live at `/groups/<namespace>/in/<slug>` (`lib/emba/group-path.ts`). Membership is `emba_role` (owner, organizer, member). Every group page wears `SuiteHead` (`app/groups/suite-nav.tsx`): Team · Members · Home · Money · Tools, which is a bottom bar on a phone.
- **The class** is 60 rows of `contact` with `cohort = 'emba-nyc-2027'`. Only one of them is linked to an account so far. `group_contact` places a contact in a group. Placing grants nothing, and people-graph's rule is that placement never joins anyone.
- **Who's close** (`lib/people/close-game.ts`, `app/c/close`, `app/c/admin/close`) builds its deck from `contacts(q, cohort)`. A classmate may play if their account is linked to a contact with a cohort. `sayAction` checks that both people share a cohort.
- **Club claims** (`campus_club_claim`) record that a *person* runs a CampusGroups club. They say nothing about a group.
- **The top bar** is `components/campus/top-bar.tsx`, drawn by the campus screen and by `app/groups/bar.tsx`. "Claim your club" leads to `/organizers`. The "Groups" and "On you" counters come in as `children`.
- **Approved look:** `public/demo/mockups-official-club.html`. It uses the grown-up campus look (soft shadows, no ink outlines, no dashed lines). Every clickable thing is a pill.

## Goals / Non-Goals

**Goals:**
- A classmate on the class list can reach the class and its game from any page in one press.
- An official club reads as different from a plain group, in the bar and in its head.
- Games belong to a club: Who's close in one club never shows another club's people.
- The founder makes the EMBA club with one press, from the list he already has.

**Non-Goals:**
- New games ("Would you go", "This or that"). They are only placeholders in the mockup.
- Marking a club official by itself from an approved CampusGroups claim. A claim can be the admin's reason to mark a club, but the mark is always pressed by hand.
- A picker for the club's picture. The club wears the group picture it already has.
- Moving the tie map, the directory and the other admin tabs off cohorts. They keep reading `cohort`.

## Decisions

### D1. The mark is its own table, on top-level groups only
`group_official(org_id, loop_id, cohort text null, marked_by, marked_at)`, with the primary key on `(org_id, loop_id)` and a foreign key to `emba_loop`. A check, kept in the code that writes the row, requires a root loop (`parent_id is null`): a club is a whole group tree, and its sub-groups are the study teams and crews. `cohort` is unique when it is not null, so one class list makes one club. Taking the mark back deletes the row. The group, its members and its placements stay.
- *Why not a column on `emba_organization`:* the mark is the admin's, not the group's owner's. A separate table keeps every existing group write unaware of it, and dropping the table removes it.
- *Why not use club claims:* a claim is about a person and a CampusGroups page, not a Loopd group.

### D2. Making the class a club is one admin action
On `/c/admin/directory` (People tab, cohort header): "Make it a club". This runs `makeClub(cohort, name, namespace)`:
1. Start a top-level group with the existing `createWorkspace`, so the admin is its owner.
2. Place every contact with that cohort in it (`group_contact`, role member, `placed_by` the admin).
3. Write the `group_official` row.

All three happen in one transaction. Pressing it again for the same cohort makes no second club: it places anyone added to the list since. The suggested name and namespace come from the cohort label, "EMBA NYC 2027" and `emba-nyc-2027`. A plain group can also be marked official, with no cohort, from the admin's Groups tab.

### D3. Placed in an official club = one press to join
For a person whose account is linked to a contact placed in an official club, but who has no role in it:
- **The bar** shows the club pill.
- **The club's pages** show its head and a "Join the club" pill where the page would be. Pressing it adds an `emba_role` member row at once, the same insert used when an access request is let in.

Nothing joins anyone without that press, so people-graph's "placement ≠ membership" rule holds. Being on the official list is what lets the press skip the organizer.
- *Why not join everyone placed on sign-in:* it would break the people-graph rule, and a classmate would find themselves in a group they never chose.
- *Why not the normal "ask to join":* the founder would then let in 60 people by hand, when the list already says they belong.

### D4. "Your clubs" is one read, used by the bar and the gate
`myClubs(q, personId)` returns the official clubs where the person holds a live role or is placed through a linked contact. For each it gives the namespace, the name, the picture, and whether the person is a member. The bar, the Games gate and `/c/close` all read it. Clubs are sorted by the last one opened (a `loopd-club` cookie written by the club's pages), then by name.

### D5. The club pill sits in the bar before "Claim your club"
`TopBar` gets a `club` prop: `{ name, short, href, picture, more: Club[] }`.
- **Wide screen:** the pill is dark (ink, on-ink text), with the group picture in a circle, the name and the check seal. It goes before the "Claim your club" pill and leads to the club's Games page.
- **Two or more clubs:** the pill shows the first and "+n", and a press opens a short list of every club (the same popover pattern as the account card), each row leading to its club.
- **Phone:** the pill shows the picture and a short name (the name with its first word dropped when it has three or more words, as in "NYC 2027") and sits beside the menu button.
- **No clubs:** no pill. The bar is unchanged.

Both bars (the campus screen's and `app/groups/bar.tsx`) pass it, so the pill appears on every page.

### D6. The head: a seal under the name, Games last
`SuiteHead` takes `official?: boolean` and a `games` page.
- **When official:** the line under the name starts with a dark "Official club" pill carrying the seal, then the usual handle and note.
- **The `games` section** comes after Tools, dark (ink) to mark it as the club's own, with "Who's close" as its small line. It shows for every member of an official club, and for a placed classmate who has not joined yet. In the phone's bottom bar it is the last button, with its own icon.
- **Inner groups** of a club wear neither, and neither does a plain group. A seal is shown only on the group that is marked.

### D7. The Games page
`/groups/<namespace>/games`, for top-level official clubs only, and not found for any other group.
- **Who may open it:** members, and placed classmates who have not joined. Anyone else gets the group's usual "not yours" page.
- **What it holds:** the Who's close ticket (the face strip, the splat title, one line, "2 min · n played" on the stub, a Play pill), then a "Groups in this club" row. That row lists the groups inside the club the viewer can open (`placeGroup(...).inside`), plus a "Start a group in the club" pill, which opens `/groups/new` with the club picked as the parent.
- **Playing:** Play opens the game in place, at `/groups/<namespace>/games/close`, reusing the `CloseGame` component inside the club's head.
- **A placed classmate who has not joined** sees "Join the club" on the ticket instead of Play.

### D8. Who's close reads a club
`gameDeck(q, club, asker)` takes `{ orgId, loopId }`. Everyone in the deck is a contact placed in that club. The groups shown inside rounds are the club's inner groups, read through `group_contact` as today, but only those under the club.
- **`sayAction(club, a, b, level)`:** checks that `a` is the viewer's own contact and that both `a` and `b` are placed in that club.
- **The organizer's `/c/admin/close`:** takes `?club=<namespace>` and defaults to the first official club with a cohort.
- **`/c/close`:** redirects to the viewer's first club's Games page, or keeps its current "sign in with your class email" line when they have none.

### D9. Look
Build from the approved mockup in the campus tokens (`--cs-*`), with soft shadows. The seal is a filled circle in the school colour with an ink check. No emoji, no dashed or dotted lines, and nothing that pushes the bar's height.

## Risks / Trade-offs

- **[A shared email links the wrong account to a contact]** → A contact is linked only through a verified sign-in (people-graph). Joining still needs the person's own press.
- **[The admin marks the wrong group]** → "Take the mark back" on the admin's Groups tab. It removes only the mark.
- **[The bar gets crowded on a laptop]** → The pill takes one slot, with a short name below 1100px. The four existing links stay as they are.
- **[Who's close with fewer than 2 placed contacts]** → The ticket shows "Not enough classmates yet" and no Play.
- **[The cohort list changes after the club is made]** → Pressing "Make it a club" again places the new contacts. Removed contacts keep their placement until the admin unplaces them, as today.

## Migration Plan

1. Run `supabase/migrations/20261212100000_official_club.sql`. It is additive and safe to run twice. There is one shared database, so it is live on localhost and in production at once.
2. Ship the code. With no `group_official` rows, nothing changes for anyone. If the table is missing, `myClubs` returns no clubs.
3. The founder presses "Make it a club" for EMBA NYC 2027 on `/c/admin/directory`.
4. Rollback: revert the code, then `drop table group_official`. The group and its placements stay as a plain group.

## Open Questions

- Should a club's owners and organizers (not only the admin) be able to place more contacts into it? For now this is the admin's only.
- When a classmate joins, should the club tell the organizer (on Home, "3 joined this week")? Left for organizer-home.
