## Context

`app/groups/[namespace]/organize/page.tsx` is the only organizer page: interest by day, open asks, announce (`lib/emba/team-organize.ts`, `listAsks`, `announceToTeam`). Events and interest are in `lib/emba/team-events.ts` and `team-interest.ts`; ideas in `team-ideas.ts`; join requests in `access-requests.ts`; dues in `lib/dues/` (change `group-dues`); kept phrases in `campus_person_interest` (change `campus-find-my-groups`). The pilot page already uses a floor of 3 before showing a count about people (`SMALLEST` in `lib/emba/pilot-metrics.ts`). Ink has the pattern for a paid thing with no payment: shown to all, a press is recorded as an ask (`lib/campus/ink.ts`).

## Goals / Non-Goals

**Goals:**
- One page that tells an organizer what is happening and what to do, in under ten seconds.
- What members want, without exposing any member.
- Honest: every number is counted from the group's own rows; nothing is estimated.

**Non-Goals:**
- Charts, date ranges, exports. Later.
- Charging for Pro. The press is recorded; payment comes with `loopd-pay`.
- Comparing groups with each other.
- Handover. Its own change.

## Decisions

**D1. Who.** Owners and organizers (`manage`), through their own sign-in. Anyone else gets the same "unavailable" page Organize gives today.

**D2. The four numbers.** (a) Going to the next event: people interested in or in on the group's next upcoming event, with its day; "No event planned" when there is none. (b) Members: people who belong, and how many joined in the last 30 days. (c) Dues in: total collected this round and "N of M paid"; left out when the group has no dues or the dues tables are absent. (d) Weeks running: consecutive calendar weeks, ending with this week or last, in which the group had an event that at least two members were in on; and how many of last week's people had also come the week before ("came back"). Each is one query in `lib/home/numbers.ts` with tests.

**D3. Needs you.** A fixed list of checks, each returning zero or one row, shown in this order, at most five: payments said-sent to confirm; unpaid members when none was reminded in three days; people asking to join; an upcoming event within seven days whose interest is under the group's usual number; an open ask closing within 48 hours with under half answered. Each row links to the page that does it. Nothing to do shows "Nothing needs you".

**D4. What members want.** Two sources, merged into one list of at most five, most wanted first: (a) the group's open ideas with how many are interested; (b) phrases kept by three or more of the group's members, with the count. A phrase kept by one or two members is never shown or counted. No name appears. "Plan it" links to the group's new-event form with the title filled in. When a campus deal's words fit a row, its one-line offer is appended ("Nisi has $2 off for 4+"); this part ships only if `fit` against deals is cheap to reuse, and is otherwise left for the deals radar change.

**D5. Setup steps.** Five steps, each done or not from the data: Claim (the group has an approved club claim, or was started by this person); Members (three or more members); Money (dues set, or "No dues" pressed); Tools (any tool on the shelf connected or copied); Go live (listed on a campus, or a join link in admit mode). The strip is hidden once all five are done or the organizer presses "Hide".

**D6. The note.** `weekNote(numbers)` is a pure function that writes up to four plain sentences from D2 to D4 (what filled, what stalled, one thing to try). It is the note for every group until a model has written one. For every group, Pro or not (the pitch of 2026-12-03 makes the co-organizer free; the limit is one note a week for each group), once the founder has set `LOOP_HOME_NOTE_MODEL=on`, the first time that group's Home is opened in a week (weeks start Monday, UTC) a model is asked for the note after the page is sent (no scheduled run: a group nobody opens costs nothing), giving it only the numbers and the wants (no names, no emails), keeps the result in `group_week_note`, and Home shows it; a failed or missing run falls back to the rule-written note. The model name is read from the gateway's list when built, not from memory.

**D7. Organizer Pro is an ask.** Until payment exists, "Get Pro" records `(group, person, when)` in `group_pro_ask` and says "You're on the list. We'll tell you when Pro opens." The admin page lists the asks. A group is "on Pro" only when the founder marks it so by hand in the database. Pro is shown as $29 a month with no Loopd fee on card dues; the fee is not waived in code yet.

**D8. Organize moves.** `/organize` redirects to `/home`. The announcement form is the last panel of Home, unchanged.

**D9. Quiet until set up.** Home works with none of the new tables: the dues number, the Pro card and kept phrases simply do not show.

## Risks / Trade-offs

- [A small group's wants identify someone] → The floor of three, and ideas already show their interest count to the group.
- [The note says something wrong] → The rule-written note only restates counts. The model is given only those counts and is told to add no fact.
- [A paid model run without a yes] → Off behind an environment variable; cost is stated in the proposal.
- [Too many "needs you"] → Five at most, in a fixed order.

## Migration Plan

One SQL file: `group_pro_ask`, `group_week_note`, and a `pro` flag for a group. Run by the founder. Safe before it (D9).

## Open Questions

- Is "weeks running" the number you want on the pitch, or "times met"?
- Should a member see the group's "weeks running" too? This design keeps Home to organizers.
