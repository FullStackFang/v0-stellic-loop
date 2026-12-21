## Context

conditional-intents stores two typed conditions per person on a want (fewest people 2–50, most cost) and settles plans when someone drops. im-in-if matches deal invitations whose conditions all hold. Group asks (organizer-hub adds a threshold) take one answer per member. The team connector has 27 tools; campus-assistant-tools has "Find what is on".

## Goals / Non-Goals

**Goals:** the "I'm in if…" screen as the most polished in the product; one count rule everyone sees the same way; members answering through their own AI.

**Non-Goals:** solving size caps or exclusions automatically; a chat window; showing anyone's condition text to anyone else; a new conditions model separate from conditional-intents'.

## Decisions

**D1. Reuse the want's condition shape, add three.** Conditions are `{min_people?, max_cost?, with_person?, window?, other?}`. The first two match conditional-intents exactly. `with_person` (a member id), `window` (a time range) are checked; `max_people`, `not_with` and `other` are stored and flagged, never solved.

**D2. Parse, then confirm.** The text goes to the gateway (model from env, as the week note) with a fixed schema; the result is shown as plain chips the member can change. Nothing counts until confirmed. Raw text, parsed result and each correction are kept; raw text never leaves the member's own view and the server.

**D3. Drop and repeat as a pure function.** `settle(answers) → {counted, dropped, unresolved}`: start with yes and confirmed yes-if; remove those whose checked conditions fail against the remaining set; repeat to a fixed point. Tested with chains (one leaving drops two more). The hub's bottleneck takes `counted`.

**D4. Organizers see totals only.** "3 people need at least 5", "1 condition needs you". No endpoint the organizer can reach returns condition text; a test asserts it for site and connector.

**D5. Maybe lapse.** Default 24 hours before closing; the answer screen says so; one warning 12 hours before. Lapse writes `ask.lapsed`.

**D6. Nudge is anonymous and limited** by a unique row per ask, person and day, same as tool-gladys' chase rows.

**D7. Connector tools** sit beside the team tools and obey the same membership and visibility rules: `list_open_asks`, `answer_ask` (state and optional text; returns parsed conditions unconfirmed), `confirm_conditions`, `propose_session`, `my_status`. Answering through an assistant still needs the member's confirm of conditions, as joining needs a tap today.

## Risks / Trade-offs

- [Parser misreads] → nothing counts until the member confirms the chips.
- [Long drop chains surprise people] → each member sees plainly whether they are counted and why ("counted once 5 are in").
- [Condition text is sensitive] → never shown to others, never in the log, never in the export.

## Open Questions

- Should a named-person condition be allowed across groups? Default: only members of the same group.
