## Why

Loopd's agents are about to pair people, suggest groups and decide when a plan is on, but what they would read is spread over tables that do not join: sign-in accounts by person id, deal pledges and invitations by typed email, guests by hashed code, ties from outings in one place, and nothing at all about what a group is for or how it behaves. The founder also knows things the app cannot see yet (who sits together, who pulls people in, which groups meet weekly and why), starting with the EMBA NYC 2027 class of 60. This change gives every person one record, makes groups the unit agents reason about, gives each group a specific profile, and puts it all behind one read for agents.

## What Changes

- **One contact per email.** A `contact` is a person Loopd knows of by email (a class directory entry, a pledge, an invitation), with what is known about them (name, preferred name, employer, title, town, cohort). It links to a `person` account when someone signs in with that address. The EMBA NYC 2027 list (60 people, from the Fall 2026 student directory) is the first cohort.
- **People assigned to groups.** The admin can place contacts in any group (an existing `emba_loop`, any size, nested), including people with no account. This is the admin's model of who belongs where; it is kept apart from real membership, which still needs the person's own yes.
- **Ties in one view.** Ties the admin states (know / friends / close) and ties observed from going out together (`campus_tie`) are read through one view with their source, strength and freshness. Stated ties never leave the admin and the server-side agents.
- **A profile for every group, specific enough for agents.** Job to be done, what they do, cadence (how often they meet), usual size, usual days and times, usual places, budget per person, how they decide, their threshold habit (how many it takes before it is on), and who leads. Each field is either stated (typed by the admin or the group's organizer) or derived (from outings, plans and wants), and says which.
- **Agent context.** One server-side read returns everything an agent needs about a person (contact, groups, ties, pull, interests, recent going-out) or a group (profile, roster, internal ties, recent plans and how they settled). Matching and recommendations call this instead of querying tables.
- **Conditions in one shape, read-only.** A view lists each person's open conditions on a plan in one shape (at least N people / needs a named person / at most a price), drawn from Go with N (`campus_intent_member`), deal steps and, once it lands, `im-in-if` pacts. This change does not change how any of them settle.
- **Built for the spring field tests.** Every person's conditions are kept as they said them, as the agent parsed them, and as they corrected them (test 1); one registry holds every random arm, drawn within each club (tests 4, 5); turnout forecasts from RSVPs and from conditions are frozen before each event (test 3); every check-in reads as one list; group profiles report formation rate, attendance per interested person and second-meeting rate; one export gives a row per person × plan.
- **The directory page is reshaped** to write contacts, stated ties and group assignments. **BREAKING** for the uncommitted `directory_person` / `directory_tie` draft only: it is replaced before its migration is ever run.

## Capabilities

### New Capabilities
- `people-directory`: contacts keyed by email, cohorts, linking a contact to an account on sign-in, the class list import, and the admin directory page (pull, notes).
- `people-ties`: stated ties (admin) and observed ties (outings) read together with source, strength and freshness; who may see which.
- `group-roster`: the admin places contacts in groups and takes them out; kept apart from membership; shown on the directory page and the group's admin view.
- `group-profile`: the agent-facing profile of a group, its fields, stated versus derived, who may edit, and how derived fields are worked out.
- `field-test-data`: stated conditions with parse and correction, the assignment registry, frozen forecasts, unified attendance, deal-page check-in, outcome measures and the research export.
- `agent-context`: the one server-side read for a person or a group, and the read-only conditions view, with what each audience may see.

### Modified Capabilities
<!-- None. Membership, Go with N, deals and im-in-if keep their requirements; this change only reads them. -->

## Impact

- **Database:** one additive migration (`contact`, `contact_tie`, `group_contact`, `group_profile`, `stated_condition`, `assignment`, `turnout_forecast`, `deal_checkin`, and five views). Replaces the unrun draft `20261210100000_class_directory.sql`.
- **Code:** `lib/directory/` becomes `lib/people/` (contacts, ties, roster); new `lib/people/group-profile.ts` and `lib/people/context.ts`; `app/c/admin/directory/` reshaped; the sign-in path links a contact when the verified email matches.
- **Coordination:** `openspec/changes/im-in-if` (another session) keys pact parties by person or email; a party's email maps to a contact, and its pacts feed `open_condition_v` once its tables exist. No edits to that change.
- **Privacy:** stated ties, pull, notes and admin group placements are the founder's private judgement; they are never shown to members or to member assistants (MCP). The privacy page gains a line on the class directory.
- **Founder steps:** run the migration and the class-list SQL by hand.
