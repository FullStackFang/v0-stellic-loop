---
name: flow-discover
description: Reaches a shared understanding of what is wanted and why, before anything is specified, by looking up facts and questioning the owner in rounds. Use when starting Large work, when a request is vague or its purpose is unstated, or when asked to discover, clarify or interrogate requirements.
---

# flow-discover

Code is cheap to produce and expensive to have got wrong. This step exists so that you and the owner mean the same thing before a spec is written.

## First

Read the sizing rule in `AGENTS.md`. If `AGENTS.md` has no agent-workflow block, say so and ask the owner to run flow-setup, or ask them which size the work is.

This step is for the size that rule sends here. For smaller work that is still unclear, ask one round of questions (step 3), then go to flow-plan or straight to the change.

If `AGENTS.md` names another skill for questioning requirements, use that skill for the questioning and come back here for the write-up.

## Steps

### 1. Look before you ask

Read what the request points at: the code it touches, the specs and project docs that cover it, `GLOSSARY.md` if there is one. Anything the repository can answer, answer yourself. Only decisions go to the owner.

### 2. Say it back

In a few lines: what you think is wanted, who it is for, and why. Name anything you found that changes the request: a conflict with existing behaviour, a constraint, a cheaper way.

### 3. Question in rounds

Ask every question that can be answered now, in one numbered list. For each:

- make it specific to this work, not a generic checklist item
- say what the answer changes
- give the answer you would recommend, so the owner can reply "yes to all but 3"

Cover, where they apply: the goal and how success is recognised; who uses it and when; what is out of scope; what would make it a failure even if it works; edge cases and failure cases; what existing behaviour must not change.

When the answers raise new questions, ask another round. Stop when no open question would change what gets built. Do not stop earlier to be polite, and do not keep going to be thorough.

### 4. Settle the words

When a term comes up that people use loosely, or two words are used for one thing, settle it with the owner and record it:

- Use the repository's vocabulary file if `AGENTS.md` names one.
- Otherwise create `GLOSSARY.md` at the repository root on the first settled term: the term, one line of meaning, and words not to use for it.

Use these terms from here on, in specs, code and tests.

### 5. Write it down, after the owner confirms

Play the whole understanding back and wait for the owner's yes. Then write the requirements:

- for one feature: in the spec location named in `AGENTS.md`, using that system's own way of starting a piece of work if it has one
- for the whole project: in `docs/project/requirements.md`

Write what must be true, not how to build it. Keep facts and assumptions apart: tag anything the owner did not say or the repository did not show as `[assumed]`.

## Done when

The owner has confirmed the playback, the requirements are written in one place, and no open question is left that would change what gets built. Next: flow-architect.
