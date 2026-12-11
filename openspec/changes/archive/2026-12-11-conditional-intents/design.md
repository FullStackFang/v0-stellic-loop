## Context

The campus front (`/c/[campus]`) holds listings (`campus_listing`), each of which can carry outings (`campus_outing`, `campus_outing_member`) that give "I'm in", invites, check-in and rewards. A member plan (`lib/campus/plans.ts`) is posted from one typed line read by rules (`lib/campus/line.ts`: time, place, @tags). Same-meaning words are grouped by the fixed table in `lib/campus/words.ts`. Loopd When has a tested email outbox (`lib/when/outbox.ts`, Resend, a switch, a 15-minute cron). A model is already called once in the app, for a group's weekly note (`lib/home/note-writer.ts`, `generateText` through the gateway, behind `LOOP_HOME_NOTE_MODEL`). A member's own assistant connects through `lib/emba/mcp.ts`; its campus tools never join for a person without a tap (`campus-assistant-tools`).

`campus-intents` (approved, unbuilt) designed an ownerless intent with proposals that are "on at 2". This change replaces it. It keeps its D1 (an intent is its own table, a plan is a listing), D2 (one outing per plan for the whole intent), D3 (silence about who added a plan), D6 keys for the close-intent offer, and D9 (lifetime, finding, share page). It drops the single "on at 2" and the matched-event proposals.

Other sessions have uncommitted edits to the `member-plans`, `campus-screen` and `outings` specs. This change therefore adds requirements only in new capabilities and does not edit those three.

Words used below: a **want** is the intent; a **plan** is a day, time, place and cost on a want; **conditions** are one person's fewest-people and most-to-pay numbers; an **act** is anything Loopd does for a person without that person pressing a button at that moment.

## Goals / Non-Goals

**Goals:**
- Per-person conditions, kept as exact numbers, on a want with no shown owner.
- One rule, in plain code, that confirms people only when their conditions hold, and is easy to prove right in tests.
- A record good enough for the trial: what was read against what was confirmed, every act against the limit it was checked with, who showed up, who met again, by arm.
- Reuse listings, outings, check-in, the outbox pattern and the assistant connection.

**Non-Goals:**
- Card holds or any payment tied to a plan going on. Cost is a number the person states; it is compared, never charged.
- Conditions about who else is going ("only if Dev comes"), about time windows, or ranked choices between plans.
- Agents that exchange messages with each other. One rule on the server sees everyone's conditions; a person's assistant only states and reads that person's own.
- Text messages and push. Email and the card on the page only.
- Matching feed events to wants; retiring "When works?"; changes to Conga, deals or the Ithaca map.
- Statistical analysis. The page gives counts; the reading of them is done by hand.

## Decisions

### D1. Tables
- `campus_intent(id, campus_id, org_id null, loop_id null, title, words text[], arm 'threshold'|'open', created_by, created_at, closed_at)`, tags through `campus_intent_tag`.
- `campus_intent_member(intent_id, person_id, min_people int default 2 check 2..50, max_cents int null, via 'typed'|'assistant', joined_at, left_at null)`.
- `campus_intent_plan(id, intent_id, listing_id, outing_id, cost_cents int default 0, repeat_of null, added_by, created_at, on_at null, lapsed_at null)`, unique (intent_id, listing_id).
- `campus_plan_answer(plan_id, person_id, answer 'can'|'cant', at)`, primary key (plan_id, person_id).
- `campus_intent_reading(id, person_id, intent_id null, line, read jsonb, confirmed jsonb null, reader 'model'|'rules', model null, at)`.
- `campus_agent_act(id, person_id, intent_id, plan_id null, kind, outcome 'done'|'refused', limits jsonb, reason null, at)`.
- `campus_intent_mail(id, person_id, plan_id, kind 'asked'|'on'|'again', created_at, sent_at, attempts, last_error)`, unique (person_id, plan_id, kind).

`created_by` and `added_by` are kept for limits and abuse only and are never sent to a page. Rows are not deleted when a person leaves (`left_at`), so the trial can count them.

*Why its own tables rather than more columns on plans:* a want has no time or place and outlives its plans. *Why a plan is a listing:* map, list, outings, check-in and rewards all key on listings (carried from `campus-intents` D1).

### D2. The rule (`lib/campus/settle.ts`)
A pure function `settle(people, cost)` where each person is `{ id, minPeople, maxCents }` and all have answered "I can":
1. Drop everyone whose `maxCents` is below the plan's cost.
2. Repeat: drop everyone whose `minPeople` is greater than the number left. Stop when nobody is dropped.
3. Those left are the confirmed set if there are at least 2 of them; otherwise it is empty.

The result is the largest set in which every member's conditions hold, and it is unique (dropping only people who cannot be satisfied by any subset of what remains never removes a member of a valid set). Tests assert both properties against a brute-force search on small random inputs. For each person not confirmed, `short(person)` gives how many more "I can" answers at their own terms it would take, which is what their card says ("on for you with 2 more").

*Alternative:* have agents trade messages until they agree. Rejected: with these two conditions there is nothing to trade, the rule above is exact, and it can be tested. If conditions about who else is going are added later the problem changes kind and this decision is revisited.

### D3. Confirming, and what "on" means
`resettle(planId)` runs in one transaction with the plan row locked, after every answer, join, leave or change of conditions on that plan's want. It computes the confirmed set and makes the plan's outing membership equal to it by adding people only. A plan is **on** when its outing has 2 or more members (`on_at` set the first time).

Being confirmed is kept once given: if someone later answers "Can't" or leaves, they are removed from the outing, and the others stay even if the count falls under one of their numbers. Each person whose number is no longer met is told once on their card ("Now 4 going; you said 5. Still in?") with "Stay" and "Drop out". The dropped spot is offered once to people on the want who said "I can" and were waiting, by re-running the rule.

*Why sticky:* pulling confirmed people out when one person drops unravels the whole plan an hour before it starts, which is the failure this product exists to prevent. The person decides, not the rule.

A plan that is not on at its start time is marked lapsed. Its card says "Not enough this time". No email is sent for that.

### D4. The two arms
`arm` is set when the want is posted: `threshold` or `open`, at random with equal chance, when `INTENT_ARMS=on`; otherwise always `threshold`. In the open arm `resettle` treats every `minPeople` as 1 and the two-person floor as 1, so a person is going the moment they answer "I can"; the conditions step shows only the cost limit; cards show a plain going count. Everything else is the same code. The arm is never shown to members and is visible on the founder's page.

*Why by want and not by person:* the threshold is a property of how a group forms; two people on one want cannot be under different rules. *Trade-off:* a person who types "if five come" on a line that lands in the open arm has that number kept in the reading but not applied. The confirm step for that want does not show a fewest-people pill, so nothing false is promised.

### D5. Reading the line (`lib/campus/intent-reader.ts`)
`readLine(line, now, campus)` returns `{ title, tags, day, time, place, costCents, minPeople, maxCents }`, each field null when not said. Two readers behind one type:
- **Rules**, always available: today's `lib/campus/line.ts` for time, place and tags, plus patterns for cost ("$10", "free"), fewest people ("if 5 come", "at least five", "need 4") and most to pay ("under $20", "max $15").
- **Model**, when `INTENT_READER_MODEL=on`: one `generateText` call through the gateway with the line, today's date and the campus's place names, asking for the same fields as JSON; the answer is checked with zod and any field that fails falls back to the rules' value. The model name is read from the gateway's list when built. Nothing about the person is sent: no name, email or id. A failure or a timeout of 4 seconds uses the rules alone.

The fields come back to the panel as pills. Nothing is posted until the person presses Post on the confirm step. A row in `campus_intent_reading` holds the line, what was read, the reader, and (on Post) what was confirmed. A reading is **corrected** when any field differs between the two. A reading never posted stays with `confirmed` null and counts as abandoned.

*Why a model at all when rules can read numbers:* the pilot question is whether software captures what people mean in their own words; the rules are the baseline it is compared against, and both are recorded for every line (the rules' reading is stored inside `read` beside the model's).

### D6. Limits and the act log (`lib/campus/agent-acts.ts`)
A person's limits on a want are their two conditions and whether they are still in it. Every act goes through `act(q, { personId, intentId, planId, kind }, effect)`:
1. Load the limits and the facts (plan cost, the confirmed count this act would produce).
2. `allowed(kind, limits, facts)`: `confirm` needs the person in, an "I can" answer, cost within their limit, and their fewest-people number met; `tell_on`, `ask` and `ask_again` need the person in and not already sent; `offer_spot` needs the person in with an "I can" answer.
3. If allowed, run `effect` and write the log row `done`; if not, write `refused` with the reason and do nothing.

`resettle` calls `act` for each confirm, so the rule and the check are two separate pieces of code that must agree; a refusal there is a defect and is what "agent error" counts on the trial page. The person sees their own rows on the want page under "What Loopd did for you", in plain words with the time.

### D7. Mail
The When outbox pattern: `campus_intent_mail`, a 15-minute cron (`/api/cron/intent-mail`), claim, send once, retry up to four times, behind `INTENT_MAIL_SENDING=on`. Three kinds, each at most once per person and plan: `asked` (a plan was added to a want you are in: day, time, place, cost, signed "I can" and "Can't" links, never who added it), `on` (to the confirmed), `again` (D8). A late joiner gets no `asked` email for plans already there; the card shows them. A want inside a group uses the same mail.

### D8. Same time next week
The cron also looks for plans whose start was between 6 and 30 hours ago, that were on, and that have no `again` rows yet. For each person who checked in (or, where the plan had no check-in, was going), it writes an `again` mail row and the card shows "Same time next week?" with "I'm in again" and "Not this time". "I'm in again" makes, once, a plan seven days later with the same place and cost (`repeat_of` set) and records "I can" for that person; everyone else on the want is asked as for any plan. Conditions carry over because they belong to the person on the want, not to the plan. A want counts as **met again** when a plan with `repeat_of` set, or any second plan on it, was on and had 2 or more people check in.

### D9. The founder's counts
`/groups/metrics` (admin only, exists) gets one table by arm: wants posted; wants with a plan; plans on; people confirmed; people who checked in; wants met again; readings, corrected readings and abandoned readings split by reader; acts done and refused. Counts only, no names. Wants made by admins in test are left out by a `trial` flag defaulting to true and set false from the same page.

### D10. Screens
Changes to the look are mocked first in `public/demo/mockups-conditional-intents.html` (phone and laptop) and built only after the founder's yes. Planned: the "+" panel becomes "What do you want to do?" with one line and, after reading, a row of pills (when, where, cost, "with at least N", "up to $N") each of which opens to fix; want rows on the campus page (title, tags, count, "I'm in"); the want card with its plans, "I can" / "Can't", and one line saying where the viewer stands ("You're going", "On for you with 2 more", "Not enough this time"); the ask card above the list; "Same time next week?"; the want page `/c/[campus]/i/[id]`. Every clickable is a pill, no floating text, fixed-height controls, no scroll bars.

### D11. Wants inside a group
A want with `org_id` and `loop_id` is seen only by that group's members, is posted from the group's Team page with the same panel, and is listed on Team and counted in Home's "What members want". Its plans are group events (`group-events`) rather than campus listings only if that needs no second code path; otherwise they are campus listings hidden from the campus list. This is settled in task 8.1 by reading `lib/emba` events before building.

**Decided (8.1, 2026-12-03):** a group's want plan is a campus listing, like any want plan. Group events (`emba_team_event`) carry their own interest, ideas and dues, and have no outing, check-in or per-person conditions, so storing plans there would be the second code path. One rule hides every want plan from the campus list: it shows there only to the people going (so they check in from it as from any plan), and everyone else finds it on its want (`withoutOthersWantPlans` in `lib/campus/want-plans.ts`). "I'm in" on such a listing is refused; going comes only from the rule. The want itself carries `org_id`/`loop_id`, which already limits who sees, joins and answers it.

### D12. A person's assistant
Two tools beside the five campus tools: `want` (a line with optional conditions: returns the read fields and a card with a "Post" or "I'm in" tap, as `interested` and joining do today) and `my_wants` (the person's wants, their conditions, where each plan stands for them). Conditions set this way are stored with `via = 'assistant'`. No tool answers "I can" for the person.

## Risks / Trade-offs

- [The trial is small and the arms may be uneven] → equal-chance assignment by want, counts shown raw; no claim of significance is made by the page.
- [The model reads a number wrong and someone is confirmed on terms they did not mean] → nothing is posted without the confirm step; the rules' reading is the fallback for any field that fails its check; corrections are counted.
- [A typed line is sent to a model provider] → only the line, the date and place names; stated on the confirm step ("Read by a model" beside the pills); off until the founder's switch.
- [Email volume: one `asked` per plan per person] → at most three plans ahead on one want; a person can leave a want from every email.
- [Sticky confirmation leaves someone in a smaller group than they asked for] → they are told once and can drop out with one press (D3).
- [Silent plans let someone add junk unseen] → plans count toward the existing three-plans-ahead limit; admin sees `added_by`.
- [Open-arm members get a different product] → the difference is one rule; the arm can be turned off with one switch, after which new wants are all threshold.
- [Collision with other sessions' campus work] → new files and new specs where possible; the campus screen and line reader are touched last, after asking the founder whether that work has landed.

## Migration Plan

One additive SQL file (the founder runs it). Code checks for `campus_intent` with a ready guard and shows today's posting until it exists. Three switches, all off at first: `INTENT_READER_MODEL`, `INTENT_MAIL_SENDING`, `INTENT_ARMS`. Order of turning on: tables, then the screens with rules-only reading, then mail, then the model, then the arms when the pilot starts. Rollback: switches off and drop the new tables; plans made on wants stay as ordinary plans.

## Open Questions

- Fewest-people default: 2 when a person says nothing. My call: yes; it matches today's smallest outing.
- Should a plan lapse earlier than its start (say three hours before) so people can make other plans? My call: not in the first version; watch what people do.
- Does the open arm need its own wording on the "+" panel so it does not invite "if five come"? My call: the same panel in both; the kept-but-unused number is itself data.
- Campuses without loaded places (Ithaca): a typed place is accepted there, as today.
