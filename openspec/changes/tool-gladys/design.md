## Context

organizer-hub gives a `JOBS` list, a guided flow, Open now with a bottleneck, and ask events in the log. Asks already support `one`/`many` choices, `done`, a reveal setting (`named | counts`), closing times, and per-person links and sending through reach (`queueAsk`, `reach-link.answerFromLink`), switched on by `LOOP_REACH_SENDING`.

## Goals / Non-Goals

**Goals:** Gladys's vote closes without her chasing anyone; signatures tracked against her own signing tool.

**Non-Goals:** e-signing, reading BoldSign or DocuSign status by API, anonymous ballots, ranked choice, quorum rules beyond "everyone or close".

## Decisions

**D1. A vote is an ask of kind `one` or `many` with chasing on.** No new engine. Chase settings live on the ask: `chase` boolean, default on for votes and signatures.

**D2. Chase schedule is fixed, not configured.** At open, at the halfway point, and 24 hours before close, to those not yet answered, through each person's chosen way. At most one per person per ask per day, enforced by the database (a unique row per ask, person and day). Alternative: organizer-set times, rejected as a form nobody fills in.

**D3. Reminders name nobody**, exactly as group-asks' reminder: "4 still to vote by Friday" plus the person's own link.

**D4. Signatures use `done` plus a confirm.** A member's "I've signed" is their answer; the organizer's confirm is a second state on that answer (`claimed → confirmed`, undo back to `claimed`). The bottleneck reads "Waiting on N signatures" for unclaimed and "N to confirm" for claimed but unconfirmed.

**D5. The link is just a link.** Stored, shown, opened in a new tab. Accepted only as https. Loopd never fetches it.

## Risks / Trade-offs

- [Chasing feels like spam] → once a day at most, three times in all, one stop pill for the organizer, the existing "Don't send me these" for members.
- [A member says signed and did not] → the organizer confirm exists for that; unconfirmed claims stay visible to the organizer.
- [Sending is off in an environment] → the job still works with the copy-to-WhatsApp reminder group-asks already has.

## Migration Plan

Additive: `chase` on asks, `confirmed_at` and `confirmed_by` on answers, `emba_team_ask_chase (ask_id, person_id, day)` unique. Rollback: chasing stops when the column is absent.

## Open Questions

- Does Gladys want results hidden until the vote closes? Default: counts while open, by the reveal setting after.
