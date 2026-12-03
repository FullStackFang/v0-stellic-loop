## 1. Mockup and yes

- [x] 1.1 `public/demo/mockups-conditional-intents.html`, phone and laptop: the "+" panel with the read-back pills, want rows, the want card in each standing ("You're going", "On for you with 2 more", "Not enough this time", "Now 4 going; you said 5"), the ask card, "Same time next week?", "What Loopd did for you", and the founder's counts table
- [x] 1.2 Stop for the founder's yes; ask whether the other sessions' campus work (member plans, campus screen, outings) has landed

## 2. Database

- [x] 2.1 Migration `supabase/migrations/<ts>_conditional_intents.sql`, additive and safe to run twice: the seven tables of design D1 with their checks and indexes, rollback note at the top
- [x] 2.2 `intentsReady(db)` guard, so every page works before the SQL is run
- [x] 2.3 Paste the SQL in the reply for the founder to run

## 3. The rule

- [x] 3.1 Tests first for `settle(people, cost)` in `lib/campus/settle.ts`: the spec's scenarios (five who want five, mixed numbers, too dear, one person), the open arm, and a check against brute force on small random inputs that the result is valid and the largest
- [x] 3.2 Implement `settle` and `short(person)` as pure functions

## 4. Wants and plans (lib/campus/intents.ts)

- [x] 4.1 Tests: post (poster in, no poster in the page model, empty refused, ten-open limit), join with conditions and defaults, change conditions, leave, last leave closes, close-want offer by shared activity key
- [x] 4.2 `activityKeys(text, tags)` in `lib/campus/words.ts` with tests (jogging = running, broad words never count)
- [x] 4.3 `postIntent`, `joinIntent`, `setConditions`, `leaveIntent`, `closeIntentFor(line)`, `intentsOn(campus, viewer)`, `intentPage(id, viewer)`; wants in campus search (search waits for the screens, 8.3)
- [x] 4.4 Tests: add a plan (day, time and place required, members only, 14 days, three-plans limit, no adder in the page model, adder and admin can cancel), a line with everything makes want and plan together
- [x] 4.5 `addPlan` in one transaction: the listing, the plan row with its outing, the adder's "I can", ask rows for the others
- [x] 4.6 `answerPlan(planId, 'can' | 'cant')` and `resettle(planId)` with the plan row locked; tests for going, waiting, the standing line, going kept when someone drops, "Stay" / "Drop out", a waiting person filling in, lapse at the start time

## 5. Limits and the log (lib/campus/agent-acts.ts)

- [x] 5.1 Tests: each kind allowed and refused, a refused act does nothing and is logged with its reason, a person who left gets no act, the log row holds the limits as they were
- [x] 5.2 `allowed(kind, limits, facts)` and `act(...)`; `resettle` and the mail go through it
- [x] 5.3 `myActs(intentId, viewer)` in plain words for the want page

## 6. Reading the line (lib/campus/intent-reader.ts)

- [x] 6.1 Tests for the rules: cost, fewest people and most to pay in several wordings, together with today's time, place and tag reading; nothing invented when not said
- [x] 6.2 Rules reader on top of `lib/campus/line.ts`
- [x] 6.3 Read `node_modules/ai/docs/` for the installed version; model reader through the gateway behind `INTENT_READER_MODEL`, zod check per field, 4-second limit, fall back to rules; a test that the request holds no name, email or id
- [x] 6.4 `campus_intent_reading` written on read and on Post; corrected and abandoned worked out from it; tests
- [x] 6.5 Tell the founder the model, the cost for each line and the switch; leave it off

## 7. Mail and next week

- [x] 7.1 Tests in the shape of `lib/when/outbox` tests: claim, send once, retry up to four, switch off sends nothing, late joiner gets no `asked`, no adder's name in any email
- [x] 7.2 `drainIntentMail`, the three emails with signed links, route `/api/cron/intent-mail` every 15 minutes, link handlers for "I can", "Can't", "Leave", "I'm in again"
- [x] 7.3 Tests then code for "Same time next week?": who is asked, asked once, the next plan made once seven days on, conditions carried, nobody going until they hold, "met again" counted

## 8. Screens (as the approved mockup)

- [x] 8.1 Read `lib/emba` events and decide how a group's want plan is stored (design D11); write the decision into design.md
- [x] 8.2 The "+" panel: one line, the close-want offer, the read-back pills, Post
- [x] 8.3 Want rows on the campus page, the want card with plans and the standing line, the ask card above the list, "Same time next week?"
- [x] 8.4 Want page `/c/[campus]/i/[id]` with "What Loopd did for you"; signed out sees title, count and sign in
- [x] 8.5 Wants on a group's Team page and in Home's "What members want"
- [x] 8.6 Check every clickable is a pill, no floating text, fixed-height controls, no scroll bars, at phone and laptop widths by screenshot

## 9. The trial

- [x] 9.1 Tests: arm assigned only with `INTENT_ARMS` on, kept for life, open arm goes at once and asks no fewest-people number, cost limit applies in both, arm absent from every member page model
- [x] 9.2 Arm assignment and the open-arm path through `resettle`
- [x] 9.3 The counts table on `/groups/metrics` by arm, admin only, test wants left out and markable; tests

## 10. A person's assistant

- [x] 10.1 Tests: `want` posts nothing until the press, the press works once for ten minutes for that person only, conditions marked as set through an assistant, `my_wants` shows only the person's own conditions, no tool answers a plan, the tool list is the eight
- [x] 10.2 `want` and `my_wants` in the campus assistant connection, with the card and the press reusing what `join` uses

## 11. Verify and land

- [x] 11.1 Run only the affected tests (`--maxWorkers=3`), `tsc --noEmit`, eslint on changed files
- [ ] 11.2 Drive it in the local browser with two accounts: post with conditions, join, add a plan, answer until it is on, drop one, next week
- [ ] 11.3 Commit on local main with `git commit -- <paths>`; list for the founder the SQL, the three switches and their order
