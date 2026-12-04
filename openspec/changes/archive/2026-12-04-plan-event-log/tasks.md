## 1. The table

- [x] 1.1 Write `supabase/migrations/<date>_plan_steps.sql`: `campus_plan_step` (D1, D2 kinds as a check, `by` check), indexes on (plan_id, at) and (person_id, at), row level security on, grants revoked, cascades on person, want and plan; additive and safe to run twice, with the rollback line in its header
- [x] 1.2 Add the table to the test database setup the want tests use, so the tests run against it

## 2. The helper

- [x] 2.1 `lib/campus/plan-steps.ts`: `logStep` taking a plan id or a listing id, working out the snapshot before the step (D3), and doing nothing for a listing that is not a plan on a want
- [x] 2.2 Want-level steps: one row per plan ahead, or one row with no plan (D4)
- [x] 2.3 Does nothing when the table does not exist, with the check cached per process (D6)

## 3. Calling it from every write path

- [x] 3.1 `intents.ts`: answerPlan (can / cant, then dropped when they were going), stayOnPlan, addPlanIn (the adder's can)
- [x] 3.2 `intents.ts`: resettle (going, by rule), answerAgain (again_yes / again_no, and the can on next week's plan)
- [x] 3.3 `intents.ts`: joinIntentIn (joined), setConditions (terms), leaveIntent (left, then dropped per plan ahead they were going on); `by` is assistant when the call came from an assistant
- [x] 3.4 `outings.ts`: leave and joinByToken's move away (dropped), check-in (checked_in), through the listing id

## 4. Tests

- [x] 4.1 `lib/__tests__/campus-plan-steps.test.ts`: one test per spec scenario, plus one per write path in group 3 asserting its row
- [x] 4.2 Run the new test and the existing want tests (`campus-intent-mail`, `campus-want-tools`, `campus-find-groups` and the intents test) with --maxWorkers=3; `tsc --noEmit`

## 5. Hand-over

- [x] 5.1 Commit on local main, only these files; paste the migration SQL in the reply for the founder to run
- [x] 5.2 (dropped by the founder) Add to the thesis doc's "Applying it to Loopd" table that changes of mind, drop-outs and decision-time snapshots are recorded from the day the migration runs
