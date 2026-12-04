## Context

Wants (openspec `conditional-intents`) keep current state only:
- `campus_plan_answer` is upserted, so a new answer replaces the old answer and its `at`.
- `campus_outing_member` rows are deleted on "Can't" (`answerPlan`), on leaving a want (`leaveIntent`), on leaving an outing (`outings.leave`) and on moving to another outing (`joinByToken`).
- `campus_intent_member` terms are updated in place (`setConditions`, rejoining in `joinIntentIn`).
- `campus_agent_act` already snapshots a person's limits, but only when Loopd acts for them, not when they act themselves.

The thesis doc ("Showing up together", linked from memory `loop-group-attendance-thesis`) needs each person's own steps and the group as they saw it at each one. localhost and production share one database, and the founder runs migrations by hand, so the code must keep working before the migration is run.

## Goals / Non-Goals

**Goals:**
- Every step a person takes, or the rule takes for them, on a want's plan is one row that is never changed.
- Each row says what the group looked like just before the step.
- The log and the live tables can never disagree.
- No change to any page, and nothing per person is ever shown.

**Non-Goals:**
- Whether an ask was seen (opens, views).
- Any model, score or prediction.
- Backfilling plans that already ran; `campus_agent_act` and the live tables are all that exists for them.
- Steps on listings that are not plans on a want (feed events, ordinary member plans).

## Decisions

**D1. One append-only table, `campus_plan_step`.** Columns: `id`, `intent_id`, `plan_id` (null for a want-level step with no plan ahead), `person_id`, `kind`, `by` (`person` | `assistant` | `rule`), `at`, and the snapshot: `can_count`, `going_count`, `in_want`, `min_people`, `max_cents`, `answer` (the person's answer before the step, or null). Plain columns, not jsonb, because these are what the research queries group and filter on.
Alternative: one jsonb event table for the whole app. Rejected: harder to query, and nothing else needs it yet.

**D2. Kinds.** `joined`, `left`, `terms`, `can`, `cant`, `stay`, `going`, `dropped`, `again_yes`, `again_no`, `checked_in`. `going` and `dropped` are the outcome side: written whenever an outing row for a plan on a want is added or removed, whatever caused it. So "Can't" while going writes `cant` then `dropped`, which makes drop-outs one simple query.

**D3. The snapshot is taken before the step.** It shows what the person saw when they decided: how many said "I can", how many were going, how many were in the want, their own terms and their answer so far. The state after a step is the next row's "before", or the live tables.
Alternative: after the step. Rejected, because the decision-time view is the point of the log.

**D4. Want-level steps (`joined`, `left`, `terms`) write one row per plan ahead, each with that plan's snapshot.** When there is no plan ahead, they write one row with `plan_id` null. A change of terms matters through each plan it affects, so each plan gets its own row.

**D5. Written by the app, in the same transaction, through one helper.** `lib/campus/plan-steps.ts` exports `logStep(q, { listingId | planId, intentId?, personId, kind, by }, now)`. It works out the snapshot itself, and does nothing when the listing is not a plan on a want, so `outings.ts` can call it on every leave and check-in without knowing about wants.
Alternative: database triggers on the three tables. They would catch every write path. Rejected for now: the rest of the app keeps its logic in TypeScript, the snapshot query would sit in PL/pgSQL with no tests beside it, and one tested helper called from about ten sites is easier to read. A test per write path stands in for the trigger's completeness (tasks).

**D6. Before the migration runs, the helper does nothing.** It checks once whether the table exists, using the `to_regclass` check `groups-found.ts` already uses, and caches the answer per process. Pages and actions behave exactly as today until the founder runs the SQL.

**D7. Private, like `campus_agent_act`.** Row level security on, all grants revoked. Only server code writes it and no page reads it. Deleting a person deletes their steps (cascade), and deleting a want deletes its steps.

## Risks / Trade-offs

- [A new write path forgets to call `logStep`] → One test per path in `campus-plan-steps.test.ts`; the helper's doc comment lists the paths; a later change can switch to triggers if a path is missed.
- [A failed log write fails the person's action] → Accepted, because the log must not disagree with the tables. The insert is a single plain row with no foreign checks beyond existing ids.
- [Extra queries on every answer] → Three counts on indexed columns per step, about four steps per answer; small next to `resettle`, which runs anyway.
- [Test data in the shared database] → Wants made in testing already carry `trial=false`. Research queries join `campus_intent` and filter on `trial`.

## Migration Plan

1. The founder runs `supabase/migrations/<date>_plan_steps.sql` (additive, safe to run twice). Before that, the code ships and does nothing (D6).
2. Rollback: `drop table campus_plan_step;`. The helper goes back to doing nothing on its own.

## Open Questions

- Should a step also note whether the person came from an email or a page? Not recorded today, and left out until there's a reason to add it.
