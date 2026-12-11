## Why

People say yes to a plan only if others do ("I'll go if at least five come and it's under $20"), and today Loopd has one "on at N" number for a whole plan and no record of what each person wanted before a group existed. The founder's I-Corps application (2026-12-03) and the Communities pitch both rest on the step before the group: say what you want and on what terms, and be confirmed only when everyone's terms hold. The spring pilot with Cornell groups has to measure three things the app cannot measure now: whether a commitment threshold changes who shows up, whether groups meet again, and whether the software read people correctly and stayed inside what they allowed.

This change replaces `campus-intents` (approved 2026-11-24, 0 of 28 tasks built). It keeps that change's intent, close-intent offer, share page and silent plans, and follows the founder's later "think really simple" direction (2026-11-28, `public/demo/mockups-say-count-repeat.html`): one line, on when enough are in, same time next week.

## What Changes

- **A want.** A signed-in person posts one line of what they want to do, with no owner shown. The line may carry a day, a time, a place, a cost and the person's own conditions. Anyone signed in can press "I'm in".
- **Each person's own conditions.** Being in a want carries two conditions: the fewest people they would go with (2 if they say nothing) and the most they would pay (no limit if they say nothing). They can change them at any time.
- **The line is read for you, and you confirm it.** A model turns the line into the fixed fields (what, tags, day, time, place, cost, fewest people, most to pay) and shows them back as pills to confirm or fix before anything is posted. With the model off, the rules that read a line today do the same job. What was read and what the person confirmed are both kept.
- **A plan on a want.** A day, a time, a place and a cost (free unless said). Anyone in the want can add one; it never shows who added it. Everyone in the want is asked once: "I can" or "Can't".
- **Confirmed only when the conditions hold.** Plain code finds the largest set of people who said "I can", can afford the plan, and whose fewest-people number is met by that set. Those people are going and the plan is on. Everyone else who said "I can" is waiting and sees how many more it takes for them. Nobody is put as going while their conditions do not hold.
- **Acting inside limits, on a record.** Everything Loopd does for a person (confirm them, tell them it's on, ask them again, offer a dropped spot) is checked against that person's limits first and written to a log with the limit it was checked against. An act outside the limits is refused and logged. The person sees their own log.
- **Same time next week?** The morning after an on plan, each person who went is asked once. Enough yeses make next week's plan, with everyone's conditions carried over.
- **The trial.** Each want is put at random in one of two arms when it is posted: with the threshold (as above) or without (you are going the moment you say "I can", as on any sign-up page). A page for the founder counts, by arm: wants, plans that went on, who showed up, who met again, readings that were corrected, and acts refused.
- **A person's own assistant can do the same.** Two tools on the existing assistant connection: say a want with conditions, and see my wants. As with joining today, nothing is posted or joined until the person taps.
- Wants inside a group: a want can be posted in a group, where only its members see it and it counts under "What members want" on the group's Home.

Not in this change: holding a card until a plan is on, text messages, matching feed events to wants, conditions about who else is going, retiring "When works?".

## Capabilities

### New Capabilities
- `conditional-intents`: wants, each person's conditions, plans on a want, "I can" and "Can't", the rule that confirms people only when their conditions hold, on and not on, leaving, the want rows and the want page, wants inside a group.
- `intent-reading`: reading a typed line into fixed fields by a model or by rules, the confirm step, and the record of what was read against what was confirmed.
- `agent-limits`: each person's limits, the check every automatic act passes through, the log, and the person's view of it.
- `intent-repeat`: "Same time next week?" after a plan that happened, and how the next plan is made.
- `intent-trial`: the two arms, how a want is assigned, and the founder's counts.

### Modified Capabilities
- `campus-assistant-tools`: two more tools (say a want, my wants), both needing the person's tap before anything is posted or joined.

## Impact

- Database (the founder runs the SQL; one shared database): new tables for wants, members with conditions, plans, answers, readings, the act log and the mail outbox. Additive only.
- New `lib/campus/intents.ts`, `lib/campus/settle.ts` (the rule), `lib/campus/intent-reader.ts`, `lib/campus/agent-acts.ts`, `lib/campus/intent-mail.ts`; changes to `lib/campus/line.ts` (cost and conditions by rule), `lib/campus/screen.ts` / `view.ts` (want rows), `app/c/actions.ts`, campus components (the "+" panel, want card), a want page, `lib/emba/mcp.ts` (two tools), `lib/home/home.ts` (wants in "What members want"), the admin page (counts).
- Outings, check-in, invites and rewards are reused unchanged: a confirmed person is a member of the plan's outing.
- A paid model run: one short read for each posted line (about a tenth of a cent each on the small model), off until the founder sets a switch. Emails go through the existing Resend sender, off until a second switch is set.
- No new dependencies.
