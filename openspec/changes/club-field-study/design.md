## Context

organizer-hub logs ask events with source and ids only. tool-members stores the plain answer and conditions separately and has a pure `settle()` function. The event log is append-only and never leaves the server (event-log).

## Goals / Non-Goals

**Goals:** a clean test of names vs count vs neither, and threshold vs none, on real club asks; an export a researcher can use without seeing who anyone is.

**Non-Goals:** dashboards for researchers; any per-person view for organizers; experiments on anything but invite version and threshold.

## Decisions

**D1. Assign per ask, not per person.** Per-person versions inside one ask leak through group chats (one person sees names, their friend sees a count) and blur the effect. Unit = ask; balanced within each group by alternating blocks. Alternative (per person) rejected for spillover.

**D2. Flag off means nothing assigned.** With `RESEARCH_RANDOMIZATION` unset, no assignment rows exist and every ask shows the group's normal setting. Tested.

**D3. Consent gates research rows, not the product.** Without consent a member's events are still used by the product but excluded from the export.

**D4. Export ids are per export.** A fresh random id per person per export run, so two exports cannot be joined to track a person. No names, emails, free text or raw condition text.

**D5. Survey is optional and separate.** Three UCLA-3 items at join and at six weeks, stored only for consenting members, exported with the same per-export ids.

## Risks / Trade-offs

- [Too few asks to see an effect] → plan for about 40 or more headcounts across the pilot; say so before analysis.
- [Running randomization before ethics approval] → the flag is off by default and only the founder turns it on.
- [Re-identification from small groups] → export drops group names, coarsens times to the day.

## Open Questions

- The consent and survey text, from the IRB application.
