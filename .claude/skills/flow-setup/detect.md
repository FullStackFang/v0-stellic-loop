# What to look for

Look, do not assume. Note the file or command behind each finding; that note becomes the `[verified: …]` tag.

## Spec systems

| Sign | System | Its own entry points |
|---|---|---|
| `openspec/` with `changes/` and `specs/` | OpenSpec | `openspec` CLI; skills named `openspec-propose`, `openspec-apply-change`, `openspec-archive-change`, `openspec-explore` |
| `.specify/` or `specs/NNN-name/` with `spec.md`, `plan.md`, `tasks.md` | Spec Kit | its own slash commands; read its folder for their current names |
| `.bmad-core/`, `bmad/`, or `docs/prd.md` with `docs/stories/` | BMAD | its agent and task files |
| `.planning/` with `PROJECT.md`, `ROADMAP.md`, `STATE.md` | GSD | its slash commands |
| `docs/adr/`, `doc/adr/`, `docs/decisions/` | decision records only | none; link them from `decisions.md` |

If two systems are present, ask the owner which one is in use, in the same message as the question about unwritten rules. Never choose for them.

## Validation commands

| Look in | For |
|---|---|
| `package.json` scripts | `test`, `lint`, `typecheck`, `check`; the test runner's config file |
| `Makefile`, `justfile`, `Taskfile.yml` | `test`, `lint`, `check`, `ci` targets |
| `pyproject.toml`, `tox.ini`, `noxfile.py` | pytest, ruff, mypy settings |
| `Cargo.toml`, `go.mod` | `cargo test`, `cargo clippy`, `go test ./...`, `go vet ./...` |
| `.github/workflows/`, `.gitlab-ci.yml`, other CI config | the commands CI actually runs; these are the most trustworthy |

Prefer the narrowest form that proves something: one test file, not the whole suite, when the suite is large. Record how to run a single file.

Treat as expensive and do not run: production builds, deploys, end-to-end suites that need live services, anything that writes to a database the repository shares with production.

## Running, releasing

Not every repository is an app. For a library or a command-line tool, "running" is how to exercise a change by hand, and "release" is how users get a new version (a published package, an install from source).

- Start command: `dev` or `start` script, `Procfile`, `docker-compose.yml`, the README's "getting started".
- Release: CI deploy jobs, platform config (`vercel.json`, `fly.toml`, `netlify.toml`, `Dockerfile`), a `RELEASING.md`.
- Rollback: only record it if a document or config states it. Otherwise write "not recorded" under Assumptions to confirm.

## Existing documents

Search the root and `docs/` for requirements, product specs, architecture notes, design systems, decision logs, status or checkpoint notes, and a glossary or vocabulary file (`GLOSSARY.md`, `CONTEXT.md`, `UBIQUITOUS_LANGUAGE.md`). Read enough of each to say in one line what it covers. Index them; do not summarise them at length.

## Installed skills

List skill folders under `.agents/skills/`, `.claude/skills/`, `.codex/skills/`, `.gemini/skills/`. For each skill whose description covers one step of the workflow (questioning requirements, domain vocabulary, test-first work, diagnosing bugs, code review, a spec system's own steps), add one line to "Which skill does which step". Skills installed only on the owner's machine do not count; other people's agents will not have them. A skill the repository ships as its product (a `SKILL.md` at the root or in a published folder) is product, not workflow: leave it out.
