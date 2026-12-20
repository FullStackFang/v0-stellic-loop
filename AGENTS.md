<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:agent-workflow -->
## How work is done here

Written by the flow-setup skill; rerun it to refresh. **Size the work first.** If unsure between two sizes, say which you chose and why, and carry on.

| Size | What it is | What is required |
|---|---|---|
| Small | a fix or tweak, no change to agreed behaviour, a few files | make the change, run Validation |
| Medium | a feature or behaviour change in one area | flow-plan (a short plan: goal, then tasks), flow-implement, flow-verify |
| Large | crosses areas, changes an interface or data, hard to reverse, or spans sessions | flow-discover, flow-architect, flow-plan, flow-implement, flow-verify, flow-handoff |

**Where things live**
- Specs and tasks: OpenSpec. Agreed behaviour in `openspec/specs/<capability>/spec.md`; work in progress in `openspec/changes/<name>/` (`proposal.md`, `design.md`, `tasks.md`). It is the only home for feature work.
- Project docs: `docs/project/` (requirements, architecture, decisions, state, handoffs). They index the older documents at the root and in `docs/`.

**Validation**
- `npx vitest run <test file> --maxWorkers=3`: one test file, about 12 seconds. Run only the files that cover what you changed. A "failed to start forks worker" timeout means the machine was busy: run it again.
- `npx eslint <paths you changed>`
- `npx tsc --noEmit`: about 30 seconds. One error in `app/conga/sim.test.ts` was already there on 2026-12-20.
- Not to be run as a check: `npm test` (307 test files, many boot a database), `npm run test:db` (drops and recreates the schema of the database it is pointed at), `npm run build`.

**Trying a change by hand:** `npm run dev`, then http://localhost:3000.

**Release and rollback:** deployed on Vercel (`vercel.json`); database changes are SQL files in `supabase/migrations/`.

**Which skill does which step**
- Exploring an idea: `openspec-explore`.
- Creating a spec and its tasks (inside flow-plan): `openspec-propose`. Add the flow task fields under each task in its `tasks.md`.
- Working through tasks (inside flow-implement): `openspec-apply-change`.
- Closing finished work, after flow-verify passes: `openspec-archive-change`.

**Habits:** reuse what the repository and its dependencies already have before building; add no dependency without asking the owner; leave code you touch no worse than you found it.

**Owner's rules** (stated by the owner, not found in the repository)
- None recorded yet.
<!-- END:agent-workflow -->
