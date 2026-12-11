## Why

Shopify gives a shop owner one screen to open each morning: what is selling, what needs them, what to do next. A person who runs a group on Loopd has a plain "Organize" page with two tables and an announcement box. The pitch promises organizers "every ask, one list" and "insights". Mockup approved 2026-12-01: `public/demo/mockups-group-suite.html`, sections 1 and 3.

## What Changes

- **Home**, a page for a group's owners and organizers, replacing "Organize" (its address keeps working and leads here; the announcement box moves onto Home).
- **Four numbers**: going to the next event, members, dues in, weeks running.
- **Needs you**: the short list of things only an owner or organizer can do now, each with one pill (confirm a payment, remind the unpaid, people asking to join, an event short of its number, an ask about to close).
- **What members want**: counts only, never names. From the group's ideas and how many are interested, and from the phrases members chose to keep in Loopd, shown only when three or more members share one. Each row has "Plan it", which opens the new-event form with the words filled in.
- **Set up in five steps**: Claim, Members, Money, Tools, Go live, shown on Home until all are done, each step leading to its page.
- **This week's note**: three or four sentences about the group's own numbers. For every group it is written by rule from the numbers. For a group on Organizer Pro it is written by a model once a week. The Pro note is shown to everyone as a locked card with "Get Pro", which records the press (there is no payment yet, as with Ink).

## Capabilities

### New Capabilities
- `organizer-home`: who may open it, the four numbers, Needs you, What members want and its privacy floor, the setup steps, the weekly note and the Organizer Pro ask.

### Modified Capabilities

(none)

## Impact

- New `lib/home/` (the numbers, the lists, the note; tests), `app/groups/[namespace]/home/` and its inner-group twin, a Home link in the group's bar for owners and organizers, a redirect from `/organize`.
- Reads `group-dues` (dues in, payments to confirm) and `campus-find-my-groups` (kept phrases) when their tables are there, and shows those parts only then.
- Database (the founder runs the SQL): `group_pro_ask` (who pressed Get Pro, for which group) and `group_week_note` (the kept note for a week).
- The model-written note uses the `ai` package through the Vercel AI Gateway. It costs a fraction of a cent per group per week and is off until the founder switches it on with an environment variable, per the standing rule on paid AI runs.
