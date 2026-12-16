## Why

Every job on the hub ends at a member answering. The belief behind the product is that people show up when they know who else is in, and the honest answer is often "I'm in if…". Wants already carry two conditions of a person's own (conditional-intents) and deals already match conditions (im-in-if), but a group's headcount takes only yes, maybe or no. Members also have no single place for what is open across their groups, and their own AI cannot answer for them with conditions. The AI club workshop needs that last part to connect to.

## What Changes

- **I'm in if… on a group headcount.** The answer screen asks "Are you coming?" (yes, maybe, no), then "Does it depend on anything?". A member types it in their own words; the group's assistant turns it into conditions (fewest people, most cost, a named person going, a time window, or other) and shows them back to confirm or correct. Raw text, the parsed result and every correction are stored.
- **Drop and repeat.** A headcount counts everyone who said yes or yes-if, removes anyone whose conditions do not hold for those remaining, and repeats until nobody drops. The hub's bottleneck uses that count. "Most people", "not if X comes" and "other" are not solved: the organizer sees "1 condition needs you" as a total.
- **Standing conditions.** A member can save a condition to their record ("I'm in if 5+ go and it's under $20") and it prefills every headcount's answer, still confirmed per ask. Saved on My information (member-control), never shown to a group.
- **Maybes lapse.** A maybe turns into a no at a stated time before closing, told when answering, warned once before.
- **Nudge the group.** Any member can press it on an open ask: one reminder to those not answered, not saying who pressed, at most once per person per ask per day.
- **My groups.** One list of everything open across a member's groups: headcounts, votes, signatures, things they owe, and "Suggest something" (a proposed session, which needs a host).
- **Your assistant answers for you.** Member tools in the group connector: list open asks, answer with conditions text (returns the parsed conditions to confirm), confirm conditions, propose a session, my status. Anyone's AI can ask what a group has on, counts only.
- **The workshop guide**, one page, for connecting a personal assistant at the AI club build night.

## Capabilities

### New Capabilities
- `ask-conditions`: I'm in if on headcounts, parsing and confirming, drop and repeat, unresolved conditions as totals, maybe lapse, member nudge.
- `my-groups`: the member's list across groups and Suggest something.
- `member-assistant-answers`: the connector tools for answering with conditions, and the workshop guide.

### Modified Capabilities

(none; conditional-intents and im-in-if keep their own behaviour)

## Impact

- `app/if/[token]` and the ask answer page share one answer component; `lib/emba/team-asks.ts` (conditions on answers), a parser on the gateway pattern, `lib/emba/team-mcp.ts` (new tools beside the 27), a My groups page.
- One additive migration: conditions on ask answers (raw, parsed, corrections), maybe lapse time, nudge rows.
- Depends on organizer-hub. Mockup first: `public/demo/mockups-tool-members.html`, starting from the approved `mockups-im-in-if.html`.
