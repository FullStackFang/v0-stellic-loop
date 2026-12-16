## Why

The product rests on one belief: people show up when they know who else is in. The pilot with Gladys, Nat and the AI club can test it properly instead of asserting it. organizer-hub already writes every ask event to the log; this change adds the consent, the replay of each count, the random assignment and an export that names nobody.

## What Changes

- **Consent on the join screen** (member-control's "What this group will see") for pilot groups, with text the founder supplies (approved by the IRB). It names that condition text is sent to an AI model for parsing. No consent, no research rows: the product works the same.
- **Count replay:** each time a headcount is counted (tool-members' drop and repeat), its inputs (ids, answers, parsed conditions, no raw text) and result are appended to the log.
- **Random assignment behind `RESEARCH_RANDOMIZATION`, off by default:**
  - each headcount is assigned "threshold" or "no threshold", balanced within each group;
  - each headcount (not each person) is assigned one invite version: names of who is in, a count only, or neither. Everyone invited to one ask sees the same version, so people in one group chat are not shown different things.
- **Both answers kept:** the plain RSVP and the conditions, separately (already stored by tool-members; the export carries both).
- **Research export:** a script that writes the log to CSV with people as random ids per export, and no names, emails or free text.
- **Attendance and a short survey:** check-ins as the outcome, and an optional three-question loneliness scale (UCLA-3) at the start and after six weeks, for consenting members only.

## Capabilities

### New Capabilities
- `field-study`: consent, count replay, random assignment and its flag, invite versions, the export, the optional survey.

### Modified Capabilities
- `event-log`: count replays are logged as events.

## Impact

- The sign-up flow (one screen for pilot groups), the ask answer and invite views (which version is shown), a script under `scripts/`, the log.
- One additive migration: consent rows, assignment rows, survey answers.
- Depends on organizer-hub and tool-members. The flag is not switched on until IRB approval; the founder holds that switch.
