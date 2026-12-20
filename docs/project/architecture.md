# Architecture

How the system is shaped. Updated only when the structure changes.

Every statement is tagged `[verified: <how>]` or `[assumed]`.

## Shape

- A Next.js App Router application: pages and API routes in `app/`, shared components in `components/`, server logic in `lib/`, server actions in `actions/`. [verified: folder listing; `package.json` has `next dev` and `next build`]
- Postgres on Supabase, reached from the server through `lib/db.ts`; schema changes are SQL files in `supabase/migrations/` (119 files). [verified: folder listing; README "Database"]
- Sign-in through Clerk (`@clerk/nextjs`). Payments through Stripe. An MCP server through `@modelcontextprotocol/sdk`. [verified: `package.json` dependencies]
- Deployed on Vercel, region `pdx1`, with eight scheduled routes under `/api/cron/`. [verified: `vercel.json`]
- A browser extension in `extension/`. [verified: folder exists; contents not read]
- `web/` is excluded from the test run. [verified: `vitest.config.mts`]

## Modules and their interfaces

Not mapped. `lib/` has one folder per area (`asks`, `campus`, `clubs`, `emba`, `games`, `people`, `pay`, and more). The repository has a `.codegraph/` index; use it to find a module's callers before changing its interface. [verified: folder listing]

## Data

Not summarised here. The migrations are the record. [verified: `supabase/migrations/`]

## Constraints

- Tests that need a database boot an in-memory PGlite one; `npm run test:db` instead drops and recreates the schema of whatever `SUPABASE_TEST_DB_URL` points at. [verified: `vitest.config.mts` comment; `supabase/tests/run.sh`]
- The installed Next.js differs from older versions; read `node_modules/next/dist/docs/` before writing Next.js code. [verified: the Next.js block in `AGENTS.md`]

## Existing documents

- [README.md](../../README.md): environment keys, running locally, the database. Describes the "Quorum board" slice. [verified: read its first 40 lines]
- [docs/loop-emba-mvp-hardening.md](../loop-emba-mvp-hardening.md): a review draft of a hardened architecture for the EMBA pilot (2026-11-06), stated as proposed, not implemented.
- [docs/database-consolidation.md](../database-consolidation.md): consolidating several projects into one hosted database (requested 2026-11-07).
- [docs/emba-signing-custody.md](../emba-signing-custody.md), [docs/emba-embeddings.md](../emba-embeddings.md), [docs/emba-provider-ownership-review.md](../emba-provider-ownership-review.md): engineering notes for the EMBA service.
- [docs/loop-resource-workspaces.md](../loop-resource-workspaces.md): runbook for private group workspaces.
- `openspec/changes/<name>/design.md`: the design of each change.

## Assumptions to confirm

- The README's description ("Quorum board", slice 1) is out of date, while its environment and database sections still hold. [assumed]
- How a change reaches production (which branch Vercel deploys) and how a deploy or a migration is rolled back are not recorded in the repository. [verified: no CI config, no release document found]
- Local development and production use the same database. [assumed; not recorded in the repository]
