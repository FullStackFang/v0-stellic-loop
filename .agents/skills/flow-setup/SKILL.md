---
name: flow-setup
description: Fits the flow workflow to one repository by reading it and writing the repo-specific parts (a block in AGENTS.md, thin adapters, project docs, validation commands). Use when the flow skills were just installed in a repository, when asked to set up or refresh the workflow, or when AGENTS.md has no agent-workflow block.
---

# flow-setup

The six flow skills (flow-discover, flow-architect, flow-plan, flow-implement, flow-verify, flow-handoff) say nothing about any one repository. This skill writes down what is particular to this one, once, so they can work here.

## Rules

- Read the repository only. Do not read private memory, global instruction files, or anything outside the repository unless the owner hands it to you.
- Add new files, one marked block in `AGENTS.md`, and, only where step 5 requires it, one pointer line or one settings key in an agent's own file. Never edit application code. Never rewrite or move a document that already exists.
- Never commit. Leave the files in the working tree and list them at the end.
- Never write a guess as a fact. A statement is a fact only if you read it in a file or ran a command and saw the result.
- If the owner asks for **report-only**, write nothing. Print the full `AGENTS.md` block you would write, and for each other file its path and a one-line summary.

## Steps

### 1. Read the repository

Follow `detect.md` in this skill's folder. Find, and note how you found each:

- the language, package manager and main entry points
- an existing spec system, and its own commands or skills
- test, lint and type-check commands, and continuous-integration config
- how a change is exercised by hand: starting the app, or running the command-line tool or library
- how a change reaches its users (a deploy, a published package, an install from source) and how it is undone
- existing documents about requirements, architecture, decisions or status
- an existing vocabulary or glossary file
- skills already installed in the repository that do one step well (questioning requirements, test-first work, diagnosing bugs)
- an existing `AGENTS.md` and other tools' blocks in it

### 2. Ask the owner once

Ask one question: "Are there rules in force here that the repository does not record? For example how tests should be run, what must never be run, or where work is committed." If you found two spec systems, ask in the same message which one is in use. Write down only what they give. If they give nothing, carry on. If nobody can be asked (you were started by another agent, say), record "owner not asked" under Assumptions to confirm.

### 3. Prove the validation commands

Before running tests, read where they write. Do not run a command that writes to the user's home folder, their configuration, or anything shared: a full production build, a deploy, a command that writes to a shared database. Record those as "not run", with the reason.

Run the rest narrowly first: one test file, lint on one file, the type check. Run a whole suite only if the single file suggests it will finish in about a minute. Record how long each took.

If the repository has no test runner, write `Tests: none found` under Validation in the block and in your report. Do not invent one.

### 4. Write the block in `AGENTS.md`

Settle step 7 first; its answer goes in the block.

Fill `templates/agents-block.md` and place it in `AGENTS.md` at the repository root, between its two markers. Create the file if it does not exist. If the markers are already there, replace only what is between them. Otherwise append the block at the end of the file, outside any other tool's markers. Leave every other line of the file exactly as it was, line endings included.

The block is loaded by every agent in every session, so keep what is between the markers to 40 lines, blank lines included, and include only what an agent could not find with one lookup. Every line is either checked against the repository or stated by the owner. Drop any heading, and any single line, that you have nothing true to put in: an unknown goes under Assumptions to confirm in the project docs, never in the block as "not recorded". Leave out the Terms line when the repository has no glossary yet. Never drop Sizing, Validation or Owner's rules. If the block runs over 40 lines, cut "Trying a change by hand" and "Release and rollback" to one line each, then shorten the notes on each validation command.

### 5. Add adapters only where needed

Some agents do not read `AGENTS.md` on their own. `adapters.md` in this skill's folder lists which, and the one-line pointer each needs. Add a pointer only for an agent the repository already shows signs of using, or that the owner names. A pointer never repeats a rule.

### 6. Write the project docs

Create `docs/project/` with the files below from `templates/`. These are about the whole project. Anything about one feature belongs in the spec system.

| File | Holds |
|---|---|
| `requirements.md` | what the product must do overall |
| `architecture.md` | how the system is shaped: its modules and their interfaces |
| `decisions.md` | decisions that are hard to reverse, surprising, or real trade-offs |
| `state.md` | built, in progress, known broken, next |
Do not create `docs/project/handoffs/`; flow-handoff creates it with the first record, from `templates/handoff.md`.

Where existing documents already cover a heading, do not write it again: link the document, or the section of it, in one line saying what it covers. Write out only the headings nothing existing answers. If one document covers several files' subjects, link its sections from each. Copy no text.

In `requirements.md`, `architecture.md` and `state.md`, tag every statement `[verified: <how>]` or `[assumed]`, and collect the assumptions again under "Assumptions to confirm" at the end. `decisions.md` takes no tags: an entry is either a decision that was made, or it is not there. Start it with links to any existing decision records and add no invented entries.

Do not create a glossary. flow-discover creates `GLOSSARY.md` when the first term is settled.

### 7. Settle where specs live

- **A spec system exists:** it is the one home for feature work. Record its location and its own commands or skills in the block, under "Which skill does which step".
- **None exists:** specs go in `specs/<feature>/spec.md` with `tasks.md` beside it; a plan with no full spec is `specs/<feature>/tasks.md` alone, with its goal at the top. Record that in the block. Create no folder until the first spec is written.

### 8. Report

End with:

1. every file you created or changed
2. each validation command, and whether you ran it
3. the assumptions the owner should confirm
4. anything that looks out of date or contradictory in the existing documents, without changing it

## Running it again

Read the existing block first. Show the owner its Owner's rules and keep them unless the owner changes them. Then regenerate only what is between the markers in `AGENTS.md`. Create any project doc that is missing. Do not touch a project doc that exists: list what looks stale in it and leave the edit to the owner.
