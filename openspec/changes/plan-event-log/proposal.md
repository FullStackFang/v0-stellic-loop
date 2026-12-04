## Why

The group-attendance thesis (predict what a person does as part of a group, never alone) needs to know what each person did on a plan and what the group looked like at that moment. Today that is overwritten or deleted: a new answer replaces the old one and its time, "Can't", leaving a want and leaving an outing delete the "going" row, and changing one's terms replaces the old terms. Every plan that runs before this is fixed is data that cannot be recovered, so it should land before the wants trial gets real traffic.

## What Changes

- A new append-only table, `campus_plan_step`: one row per thing a person does, or that happens to them, on a plan of a want. Rows are never updated or deleted by the app.
- Each row carries the group as it stood right after the step: how many said "I can", how many are going, how many are in the want, and that person's own terms.
- The steps logged: answered "I can", answered "Can't", pressed Stay, made going by the rule, dropped from going, left the want, changed their terms, joined the want, answered "same time next week" (yes or no), checked in.
- Steps are written in the same transaction as the change they describe, so the log and the tables never disagree.
- Nothing on any page changes, and no existing table or column changes. Nothing in the log is shown to members or organizers.

Out of scope: whether an ask was seen (opens/views), a model or predictor of any kind, backfilling plans that already ran.

## Capabilities

### New Capabilities
- `plan-event-log`: the append-only record of each person's steps on a want's plans, each with the group's state at that moment, kept for research and never shown per person.

### Modified Capabilities
<!-- None: conditional-intents is not archived yet and its behaviour does not change; the log only records it. -->

## Impact

- Migration: `supabase/migrations/<date>_plan_steps.sql` (one table, two indexes, row level security on, all grants revoked). Additive and safe to run twice; the founder runs it by hand.
- `lib/campus/plan-steps.ts` (new): one function that writes a step and its snapshot, and does nothing for listings that are not plans on a want.
- Calls from `lib/campus/intents.ts` (answerPlan, stayOnPlan, resettle, joinIntentIn, setConditions, leaveIntent, addPlanIn, answerAgain) and `lib/campus/outings.ts` (leave, joinByToken moving away, check-in).
- Tests: a new `lib/__tests__/campus-plan-steps.test.ts`; existing want tests run as before.
- Privacy: the same as `campus_agent_act`: server-only, no page reads it. Deleting a person deletes their steps (cascade).
