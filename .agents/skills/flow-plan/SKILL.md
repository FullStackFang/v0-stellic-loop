---
name: flow-plan
description: Turns a spec, or a goal of a few lines, into tasks that a fresh agent can each finish and prove alone. Use when Medium or Large work is ready to be broken down, when asked to plan or write tasks, or before implementing anything bigger than a small fix.
---

# flow-plan

A task is good when an agent that has seen nothing else can do it and show it is done.

## First

Read the sizing rule in `AGENTS.md`. If `AGENTS.md` has no agent-workflow block, say so and ask the owner to run flow-setup, or ask them which size the work is.

- If the rule requires no plan for this work, make the change, run the validation commands, and stop.
- If it requires a short plan, write the goal in a few lines, then the tasks. No full spec is needed.
- If it requires the earlier steps, the requirements and design must already be written. Plan from them.

## Where the plan goes

In the spec location named in `AGENTS.md`. If the repository has its own spec system, create the piece of work through that system's own command or skill, and add the fields below to its task file in its own format. For a short plan, use that system's smallest form; the goal stands in for the spec. Do not start a second place for tasks.

## Cutting tasks

- **Thin slices, not layers.** Each task goes through every layer it needs and leaves something that works and can be checked. "Add the table", "add the endpoint", "add the screen" as three tasks is wrong; "a person can export one report" is right.
- **One fresh context each.** If a task needs more reading than an agent can hold alongside the work, split it.
- **Order by dependency.** The first task should produce the thinnest working path; later tasks widen it.
- **Split only where it matters.** If two pieces would always be done and checked together, they are one task.

## What every task carries

In this order, with these names:

- **Goal:** one line, traceable to the spec or goal.
- **Inputs:** the spec sections and the files to start from. The implementer may read further as the task needs and lists what else it read.
- **Constraints:** what must not change, and the conventions to follow.
- **Acceptance criteria:** statements someone can observe and check. "Works correctly" is not one.
- **Verify:** the exact commands, taken from Validation in `AGENTS.md`, and what a pass looks like. Where no command covers a criterion, the exact check to do by hand and what should be seen.
- **Rollout and undo:** only for a task that touches stored data, a migration, or anything already live. How it goes out, and how it is undone.
- **Depends on:** other tasks, or "none".

See `task-format.md` in this skill's folder for a good task and a bad one.

## Check the plan

Before handing it over, for each task ask: could a fresh agent with only this task finish it and prove it? Then, across the plan:

- Does every requirement have a task?
- Do the acceptance criteria, taken together, add up to the goal?
- Does any task depend on something no task produces?

Fix what fails. Then show the owner the task list, one line per task, and say which size you judged the work to be.

## Done when

The tasks are written in one place and each passes the check. Next: flow-implement, one task at a time.
