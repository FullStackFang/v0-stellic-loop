<!-- BEGIN:agent-workflow -->
## How work is done here

Written by the flow-setup skill; rerun it to refresh. **Size the work first.** If unsure between two sizes, say which you chose and why, and carry on.

| Size | What it is | What is required |
|---|---|---|
| Small | a fix or tweak, no change to agreed behaviour, a few files | make the change, run Validation |
| Medium | a feature or behaviour change in one area | flow-plan (a short plan: goal, then tasks), flow-implement, flow-verify |
| Large | crosses areas, changes an interface or data, hard to reverse, or spans sessions | flow-discover, flow-architect, flow-plan, flow-implement, flow-verify, flow-handoff |

**Where things live**
- Specs and tasks: {spec location}
- Project docs: `docs/project/` (requirements, architecture, decisions, state, handoffs)
- Terms: `{glossary file}`. Use its words in code, tests and docs.

**Validation**
- {command}: {what it proves; any limit on how to run it}
- Not to be run as a check: {command and why}

**Trying a change by hand:** {how to start or run it, and where to look}

**Release and rollback:** {how a change reaches users, and how it is undone}

**Which skill does which step**
- {step}: {existing skill or command to use}

**Habits:** reuse what the repository and its dependencies already have before building; add no dependency without asking the owner; leave code you touch no worse than you found it.

**Owner's rules** (stated by the owner, not found in the repository)
- {rule}
<!-- END:agent-workflow -->
