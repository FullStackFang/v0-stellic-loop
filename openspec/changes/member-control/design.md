## Context

Today: people and roles live per organization and group (`emba_role`); the EMBA pilot has export and delete with reauthentication and tombstones (`lib/emba/privacy.ts`); assistants act through leases with scoped actions (`lib/emba/consent.ts`), already listed and revocable on `/groups/connections`; the people graph (open change people-graph) holds one contact per email with directory fields (name, preferred, employer, title, location, cohort, LinkedIn) and admin-only marks; aggregates on Home use a floor of 3.

## Goals / Non-Goals

**Goals:** a person sees and controls everything held about them in one place; a group gets counts, never more than a member granted; the rules hold on the site and through every assistant.

**Non-Goals:** sharing a member's record with outside membership systems or forms (roadmap); a hosted assistant (roadmap); restructuring existing tables.

## Decisions

**D1. A layer over today's tables, not a move.** Grants are rows `(person, org, loop, field, granted_at, revoked_at)` read by one function `visibleFields(viewer, person, group)`. Every organizer-facing read of a member goes through it. Alternative: move all data to a person-owned store, rejected as a rewrite with no gain the layer does not give.

**D2. Three sources, labelled.** `given` (typed by the person), `directory` (from a community's published list, carrying the list's name), `derived` (from activity: attendance, groups, ties from shared events). My information groups fields by source. Admin-only marks (pull, note) are not shown to groups; see Open Questions.

**D3. Directory facts need no grant inside their community.** A group whose organization is the directory's community (EMBA NYC 2027 groups for the EMBA NYC 2027 list) sees directory fields without a grant. A group outside it sees them only if granted. Directory facts prefill the person's record when they sign in with a matching verified email (people-graph: "a contact links to an account only by a verified email").

**D4. Required fields are few and named by the group.** A group may require at most: name, email for reminders. Everything else is optional. Approval is one press; changing it later is per field on My information.

**D5. Floor on every aggregate.** Any count shown to a group that could be about fewer than 3 people is shown as "fewer than 3" or not at all. One helper, used by Home, insights, the hub's bottleneck totals of conditions, and the assistant tools. The bottleneck's plain counts of answers ("Waiting on 2 people") are allowed: they count answers to the group's own ask, not personal details.

**D6. Who looked.** Opening a member's profile page or exporting a roster writes a view row (group, viewer's role, time). The member sees the group and role, not the organizer's name. Shown to the person for 12 months.

**D7. Delete = hide now, purge at 30 days.** Day 0: tombstone (existing), sign-out everywhere, leases revoked, hidden from every group. Day 30: personal details purged, answers kept as anonymous counts, research rows keep only random ids. Signing back in before day 30 undoes it. Directory listing stays with its source but is unlinked from activity.

**D8. Retention.** Raw condition text purged 90 days after the ask closes (parsed kept). Profile views kept 12 months. Nothing else expires in this change.

## Risks / Trade-offs

- [Every read path must use visibleFields] → a test sweeps organizer-facing reads (site and connector) and fails if one returns an ungranted field.
- [Directory "public within community" leaks outside it] → D3 ties it to the community's organization; a test covers a group outside it.
- [Undo window delays real deletion] → stated on the delete screen; a "delete now" pill skips the wait after reauthentication.

## Migration Plan

Additive: `person_grant`, `profile_view`, `deletion_request (person, requested_at, purge_at)`. Existing members get grants equal to what their groups see today, so nothing disappears for organizers on day one; members can then reduce them. Rollback: stop reading grants (organizers see what they see today).

## Open Questions

- The founder's private marks on people (pull, note) are personal data under any PII regime: a person asking for their data would be entitled to them. Show them on My information, or delete them? Default until answered: not shown, kept admin-only, listed here as a known gap.
- Confirm the deletion rule (D7) and the 30-day window.
