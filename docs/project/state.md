# State

What is true now. Short, and kept current: flow-verify adds a line when work passes, flow-handoff updates it when work pauses.

Every statement is tagged `[verified: <how>]` or `[assumed]`.

## Built

88 capability specs in `openspec/specs/` and 55 archived changes in `openspec/changes/archive/`. [verified: counted, 2026-12-20]

## In progress

23 open changes in `openspec/changes/`; each has its own `tasks.md`. [verified: counted, 2026-12-20] For what is left in each, see [docs/coming-soon.md](../coming-soon.md) (written 2026-12-11).

## Known broken

- `npx tsc --noEmit` reports one error: `app/conga/sim.test.ts(350,36): Property 'id' does not exist on type 'Line'`. [verified: ran it, 2026-12-20]

## Next

Checks on the live site still owed by the owner are listed in [openspec/live-checks.md](../../openspec/live-checks.md). [verified: read it]

## Earlier checkpoints

- [docs/continuation-checkpoint.md](../continuation-checkpoint.md): 2026-11-08.
- [docs/emba-current-state.md](../emba-current-state.md): the EMBA work, 2026-11-07.

## Log

- 2026-12-20: workflow set up by flow-setup.

## Assumptions to confirm

- The working tree held uncommitted changes in about 70 paths on 2026-12-20, from several sessions; the type error above may belong to that unfinished work. [assumed]
