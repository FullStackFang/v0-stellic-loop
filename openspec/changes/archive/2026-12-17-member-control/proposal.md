## Why

Loopd will hold what members say they need ("I'm in if…"), where they went, which groups they are in and who they know. A member must control that, and a group must learn from its members without seeing any one of them more than they allowed. Firms that run on personal data converge on the same shape: one place to see everything held (Google's Data & privacy, Meta's Accounts Center), visibility set per field and per audience (LinkedIn), connections you can see and cut (Plaid Portal), download and delete with a grace period (Google Takeout, Apple and Meta's 30-day deletion), a record of who looked (LinkedIn), and aggregates with a minimum group size. Loopd adopts that shape now, before the hub's tools collect much.

Decided by the founder (2026-12-16):
- A person controls their data; a group gets aggregate insights.
- Directory facts published by an institution (for example the EMBA NYC 2027 class list) are public within that community. They need no grant, and they enrich the person's record.
- Votes are a tool and are built (tool-gladys).

## What Changes

- **One record per person, three sources.** Everything Loopd holds about a person is shown by where it came from: **you gave it** (profile fields, standing conditions, answers), **your community's directory** (name, employer, title, cohort from a published class list), **from what you did** (attendance, groups, ties drawn from shared events).
- **A membership is a grant.** Joining a group shows one screen, "What this group will see": the fields it needs, the optional ones, and the research consent, approved once. Directory facts of the same community are visible to its groups without a grant, labelled with their source. Nothing else crosses: a group never sees a member's other groups, answers to other groups, conditions or history elsewhere.
- **Groups see aggregates.** Insights, Home's numbers and What members want are counts over members, shown only when at least 3 people make up the number (the existing privacy floor). Condition text is never shown to anyone but its author.
- **My information**, one page: every field by source; which group sees what, changeable per group and per field; the assistants connected and what each may do, each removable; standing conditions; download everything (JSON and CSV); delete.
- **Who looked.** Each time an organizer opens a member's profile or exports a roster that includes them, the member can see it on My information (group, role, when).
- **Correct, don't delete, directory facts.** A person can correct a directory fact or hide the extras they added; the institution's listing itself stays, unlinked from their activity if they delete their account.
- **Delete with a 30-day undo.** Deleting hides the person everywhere at once and purges their personal details after 30 days unless they come back. Groups keep anonymous counts of past events. The research log keeps only random-id rows, as the consent says. The retention rule is provisional until the founder confirms it.
- **Short memories by default.** Raw condition text is deleted 90 days after its ask closes; the parsed conditions stay with the answer.

## Capabilities

### New Capabilities
- `member-control`: sources of a person's record, grants per membership, the join screen, My information, who looked, aggregates with a floor, download, delete with undo, retention.

### Modified Capabilities

(none; people-graph's directory and the EMBA pilot's export and delete are extended in design, and their specs are unchanged)

## Impact

- Extends `lib/emba/privacy.ts` (`exportPersonalData`, `deletePersonalData`, tombstones) from the EMBA pilot to every group; reads `lib/people/contacts.ts` for directory facts; uses the floor in `lib/emba/pilot-metrics.ts` (`SMALLEST = 3`); the existing `audit()` for who looked; assistant grants (leases) for connected assistants.
- One additive migration: grant rows per membership and field, profile-view rows, deletion requests with their undo time.
- Runs after organizer-hub and before tool-gladys. Mockup first: `public/demo/mockups-member-control.html`.
