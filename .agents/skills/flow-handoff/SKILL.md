---
name: flow-handoff
description: Writes a durable record of where work stands so that another agent or a later session can pick it up without the conversation. Use when Large work finishes or pauses, when a session ends with work unfinished, when context is running out, or when asked to hand off or checkpoint.
---

# flow-handoff

The conversation will be gone. What is written in the repository is what the next agent knows.

## When

- At the end of work for which the sizing rule in `AGENTS.md` requires it.
- Any work that stops unfinished, whatever its size.
- Before a context is cleared or compacted, if work is in progress.

Work that finished and passed verification needs no handoff unless the sizing rule in `AGENTS.md` asks for one.

## Write the record

Create `docs/project/handoffs/YYYY-MM-DD-<topic>.md` (and the folder, if this is the first) with these five headings:

- **Done:** what is finished and verified, with links to the spec, the tasks and the commits. Say what verified it.
- **Not done:** what remains, in order, with the task each belongs to. Include anything started and left half-way, and say what state it is in.
- **Decisions made:** choices made along the way and why, including ones the owner made. A decision that is hard to reverse, would surprise someone new, or was a real trade-off also goes in `docs/project/decisions.md`.
- **How to resume:** the first file to open or command to run, and what the reader should see if things are as you left them.
- **Open questions:** what needs the owner, and what is unknown.

## Write for someone who was not here

Read it back as an agent with no memory of this session:

- Does every "it", "the fix", "the new approach" name what it means?
- Are files given by path, and commands in full?
- Is anything stated as done that was not run and seen to pass?
- Would this reader repeat work already finished, or miss work that is not?

Leave out the story of how you got here. Keep what is true now and what to do next.

## Update the state

In `docs/project/state.md`, move items between Built, In progress, Known broken and Next so the file matches the handoff. Link the handoff from "In progress" if work remains.

## Done when

The record exists, `state.md` agrees with it, and a fresh agent could resume from the "How to resume" section alone.
