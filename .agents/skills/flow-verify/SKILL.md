---
name: flow-verify
description: Checks finished work independently, in a fresh context, against its goal, its acceptance criteria and the project's recorded constraints, and reports evidence. Use when Medium or Large work has been implemented and before it is called done, when asked to verify or review a change against its spec, or when a task claims completion without evidence.
---

# flow-verify

Finishing is not the same as being right. The one who built it is the worst placed to see what it missed.

## Who runs this

A fresh context: a separate agent where one can be started, otherwise a new session. Never the same context that did the implementing.

If you did the implementing, do not verify. Start a separate agent with the three things below, or stop and give them to the owner to paste into a new session.

**Give the verifier:** the goal or spec, the tasks with their acceptance criteria, and the diff of the change, limited to the files the tasks list as changed. A working tree may hold other people's unfinished work; that is not part of this change.

**Do not give it:** the implementer's reasoning, summary, or claims about what passes. It must find out for itself.

If you are handing this to a separate agent, pass those three things and this skill, and nothing else.

## Checks

Do all six. For each item record pass, fail, or not checkable, with evidence.

1. **Rerun the commands.** Run every Verify command from the tasks, and the validation commands in `AGENTS.md` that apply. Read the output. Quote the line that shows the result.
2. **Check each acceptance criterion** against the code and the output. Point to the test or the behaviour that shows it. A criterion with no test and no observable behaviour is not checkable, not passed.
3. **Check the criteria cover the goal.** Read the goal or spec again. Is there something it asks for that no criterion checks? A plan can be followed perfectly and still miss the point.
4. **Check the constraints.** Does the diff break anything in `docs/project/architecture.md`, a current entry in `docs/project/decisions.md`, or a task's Constraints? Does it change a public interface or a data shape that the owner did not decide?
5. **Check the diff's edges.** Changes outside the task's scope; new dependencies; things built that the repository already had; missing handling for the failure cases the design named.
6. **Check it running**, for anything a person uses. If `AGENTS.md` says how to start and view the app, do it and try the criteria by hand. If you cannot, mark those criteria not checkable and say what you would need.

## Report

| Item | Result | Evidence |
|---|---|---|
| {criterion or check} | pass / fail / not checkable | {command and output line, file and line, or what you saw} |

Then one line: **passed**, **failed**, or **passed with items not checkable**.

Do not soften a fail. Do not mark something passed because it probably works.

## After

- **Passed:** add one dated line to the Log in `docs/project/state.md`: what passed, with a link to its spec or plan. For work in a spec system that has its own closing step, tell the owner it is ready for that step; the owner or the implementer runs it, not the verifier.
- **Failed:** change nothing. Return the failures to whoever implements. Fixes go back through flow-implement, then this skill again.
- **Not checkable items:** list them for the owner. They decide whether that is enough.

The verifier does not fix what it finds. A verifier that fixes is an implementer nobody checked.
