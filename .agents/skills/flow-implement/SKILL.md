---
name: flow-implement
description: Carries out one planned task with only the context that task needs, test-first where it can, and proves it with the task's own checks. Use when a plan has a task ready to build, when asked to implement or continue a task, or when picking up work from a handoff.
---

# flow-implement

One task, done as written, proved before it is called done.

## First

Read the sizing rule in `AGENTS.md`. If `AGENTS.md` has no agent-workflow block, say so and ask the owner to run flow-setup, or ask them which size the work is. If the rule requires no plan for this work, there is no task: make the change, run the validation commands, and stop.

Otherwise take the first task that is not done and whose dependencies are done. Do one task per run of this skill.

## Keep the context small

Long sessions fill up with things that no longer matter, and work gets worse. So:

- Start each task in a fresh context where you can: a new session, or a separate agent given only the task.
- Read the task, then its **Inputs**. Read further only when the task needs it, and note what else you read.
- Do not load the whole plan, the whole spec, or files the task does not touch.

## Do the task

1. **Read the Constraints** before writing anything. They say what must not change.
2. **Use the repository's terms.** If there is a glossary, name things with its words.
3. **Work test-first by default.** Where the task changes behaviour and the repository has a test runner:
   - write one test for one acceptance criterion and watch it fail for the right reason
   - write the least code that makes it pass
   - repeat for the next criterion
   If `AGENTS.md` names a skill for test-first work, use it. If you do not work test-first (no test runner, a change with no behaviour to test), say why in the task.
4. **Reuse before building.** Look for what the repository already has before writing something new.
5. **Run Verify.** Run the exact commands in the task and read the output. A check you did not run has not passed.
6. **Mark the task done** where the plan lives, with what you ran and what it showed, the files you changed, and the files you read beyond the Inputs.

## Stop instead of widening

Stop and report, without going further, when:

- the task is wrong: it contradicts the spec, or cannot work as written
- the task is much larger than written
- doing it properly would change something the Constraints protect
- an acceptance criterion cannot be met

Say what you found and what you would change in the plan. Fixing the plan is flow-plan's job; a change to an interface or data shape is the owner's decision.

Do not fix unrelated problems you notice. Note them for the owner.

## Done when

Every acceptance criterion is met, Verify was run and passed, and the task is marked done with the evidence. After the last task, the next step is flow-verify, in a context that did not do this work.
