## Context

The extension (`loopd-browser-extension`, `events-across-cornell`, version 0.4.0) runs on Luma, Posh, Eventbrite and CampusGroups pages and floats Loopd over any page on a toolbar press. It knows an event only if Loopd already lists it (feeds, posted plans, "I'm in" from the card). The side panel's week lists feed events only (`lib/campus/ext-panel.ts`, `familyEvents`, `origin='feed'`), so even a plan made by pressing "I'm in" on a Luma page is missing from it.

"Who you know" (`lib/campus/knows.ts`) is two things today: sharing a group, or having checked in on the same Loopd outing. `going-together` counts outings both checked in on and is never shown.

The extension's send whitelist (`events-across-cornell` D14) allows page addresses, rooms and pictures of open events, Go with / Can't / Not for me and rule-match ids, and nothing from other pages. Cornell approved reading signed-in CampusGroups pages; members-only events stay on the laptop.

The founder's direction (2026-12-04): make Loopd useful for a person whatever group and whatever service; respect personal data without a blanket "never"; make it useful for behavioural data and for finding groups; one day let this agent act in the browser. Reference: Gigi builds a warm-introduction graph from contact and calendar metadata (who met, how often, how recently), not from message content.

## Goals / Non-Goals

**Goals:**
- A person's events on other services appear in Loopd without entering them again.
- The people they go out with, on any service, inform who they know and which groups they are in.
- Nobody's name, photo or profile link is held by Loopd unless that person joined.
- The data model carries signed-up versus turned-up for the attendance thesis.
- Adding a service is adding a reader; the server does not change.

**Non-Goals:**
- Acting on the person's behalf on other services (registering, answering RSVPs). The shapes here are what that later builds on.
- Reading email, messages or contacts. Calendar stays as it is: free/busy on the laptop.
- Showing any count, score or rank of a person (`going-together`, `loop-ranking-silent`).
- Making groups without people accepting them.
- Posh, Eventbrite and CampusGroups readers beyond the shape: Luma is the first slice; the others follow the same contract in later tasks.

## Decisions

**D1. Three kinds of data, three rules.**

| Kind | Example | Rule |
|---|---|---|
| Yours | you are going, hosting, waitlisted; you checked in | sent, after the consent at Connect; hideable per event |
| Others', identifying | guest names, photos, profile links | used on the laptop only |
| Others', relational | "these people were at this event" | sent only as codes that name no one |

Alternative considered: keep everything on the laptop (no server graph). Rejected: groups and "who you know" across people need a shared graph, and each person's own laptop sees only their side. Alternative: send names. Rejected: Loopd would hold the names of people who never chose it, and the extension would need a much heavier disclosure.

**D2. Guest codes.** On the laptop: `h = SHA-256("luma:" + profileId)` for each guest whose profile id the page shows. On the server, on arrival: `code = HMAC-SHA256(LOOPD_GUEST_KEY, h)`; only `code` is stored, `h` is never written or logged. Guests whose page entry carries no stable id are not sent. The person's own code is computed the same way from their own profile id on that service.
Why two steps: the raw id never leaves the laptop, and the stored code cannot be recomputed by anyone without the server's key. Service profile ids (Luma's `usr-…`) are random, so the laptop hash alone is not guessable from a list of names.
Codes are personal data in law (pseudonymous). They are treated as such: covered by the consent, removable, deleted with the account.

**D3. Readers and the common shape.** `extension/readers/<service>.js`, each exporting `isMine(url)` and `read(document) → { kind: 'event' | 'list', events: [{ link, title, starts, ends, place, host, status, guests: [{ id, name }] , guestsShown }] }`. `status` is the person's own: `going | waitlist | hosting | interested | cancelled | null`. `guestsShown` is false when the host hides the list; then `guests` is empty and nothing about guests is read. Selectors live in one table per reader, as `pages.js` does for CampusGroups, so a layout change touches one table. The Luma reader reads: the home page's upcoming list (events the person is signed up for) and an event page (status, host calendar, guest list).

**What a Luma event page carries** (checked 2026-12-05 on the Holiday Party page, signed out): the page's `__NEXT_DATA__` holds `initialData.data` with `event` (`name`, `start_at`, `end_at`, `timezone`, `url`, `geo_address_info`, `show_guest_list`), `calendar` (the host calendar: `api_id`, `name`), `hosts[]`, `guest_count` (41) and `featured_guests[]` (10), each with `api_id` = `usr-…`, a stable random id, plus name, avatar and social handles. Signed in, `guest_data` carries the person's own `approval_status` and tickets. So: the ids D2 needs exist and are shown even to visitors who are not signed in; a page shows 10 guests, and the rest only when the person opens the guest list (rows link to `/user/usr-…`). The reader takes featured guests from `__NEXT_DATA__` and, when the list is open, the `/user/usr-…` links in it. Never sent: names, avatars or handles. Still to check on a signed-in page: the `approval_status` values (going, waitlist, pending) and where the person's own `usr-` id sits (the reader fails closed until it is found).

**D4. What the extension sends** (new kinds in the D14 whitelist, checked field by field in `worker.js`):
- `attendance`: `{ link, title, starts, ends, place, host, status, service }` for the person's own events only (status not null), at most 50 per send.
- `guests`: `{ link, service, codes: [h…] }`, at most 500 codes per event, only when `guestsShown`.
- `self`: `{ service, h }`, the person's own code, once per service.
- Unchanged: everything D14 already allows. Never: guest names, photos, profile links; members-only CampusGroups events (unless pressed "Share with my group").

**D5. One event, many links.** New table `campus_event_link(listing_id, service, link unique)`. An arriving event is matched by its link; failing that, by the same campus, start within 15 minutes, and a title similarity above a set bar (normalised words, Jaccard ≥ 0.6) and the same place when both have one; failing that, a new listing with `origin='service'`. A wrong merge can be split by the admin (admin › Events); merges are logged.
Alternative: a model to match. Rejected for now: the plain rule is cheap and explainable; the model reader can be added where the plain rule is unsure.

**D6. Who sees a service event.** A listing with `origin='service'` is seen by: the people going to it who are members, and the people who know one of them (D8). It is not on the whole campus list unless it also comes from a feed. Its title and time are shown; its link is shown only to people going and people who know someone going. A person's "Hide from Loopd" removes their attendance and, if they were the only member on it, the listing.
Why: an event on Luma may be invitation-only; being signed up does not make it public. Showing it along existing ties matches what a friend would tell a friend.

**D7. A person's status, kept as history.** New table `campus_attendance(person_id, listing_id, service, status, first_seen, last_seen, hidden_at)` plus `campus_attendance_change(person_id, listing_id, from, to, at)`. Check-in stays where it is (`campus_outing_member.checked_in_at`); the extension never asks "Did you go?": a door check-in read from the service counts by itself; otherwise, the morning after, the row asks "Go again with …?" and either answer writes the same check-in; "Didn't make it" and no answer record nothing (unknown, never "didn't go"). This is the signed-up → turned-up record the thesis needs.

**D8. Ties.** New table `campus_tie(a, b, events, weight, last_at)` where `a`, `b` are either a person id or a guest code (`kind` columns say which), `a < b`. Built nightly, and on each `guests` send, from co-attendance: each shared event adds `1 / log2(2 + size)` (small events count more), times 2 if both checked in, decayed by half every 180 days. "Who you know" (`knownTo`) adds members with a tie weight above a bar, with the line "Went to things with you", below a shared group and above nothing. `timesOut` adds events both members checked in at, from any service (`going-together` delta). Ties between codes are kept for when those people join; they are never shown to anyone.

**D9. A code joins its person.** On `self`, the server keys `h` and, if `code` exists in `campus_tie`, rewrites those rows to the person's id in one transaction and records the claim. A code can be claimed once; a second claim of the same code by another account is refused and logged (someone else's profile).

**D10. Suggested groups.** Nightly: among members, find sets of 3 to 12 people whose pairwise ties each have at least 3 shared events in the last 120 days (cliques on a thresholded tie graph, greedy, largest first, a person in at most 3 suggestions). Name it from the most common host among their shared events. If that host already matches an existing Loopd group the members are in, suggest joining that group instead. The suggestion is shown only to the members in it, each sees only the members they know (D8), and it becomes a group only when at least 2 accept; nobody is added without accepting.

**D11. Panel.** "You're going" (top of the panel, above Picked for you): the person's own attendance with status going/hosting, their outings, and Go with that reached its number, this week, all sources, using the same rows. Each row's faces: members they know who are going (server), then, on the laptop, names from the guest list the service showed them that match nobody known, as "+ 12 on Luma". The week list (`familyEvents`) adds `origin in ('member','service')` listings the person may see (D6).

**D12. Consent.** At Connect, before the token is given, one card: "Loopd reads the events you're signed up for and who is going, on the sites it works with, while you visit them. Your own plans are shared with your groups and the people who know you; you can hide any one. Other guests are kept as codes that name no one, until they join Loopd." With [Connect] and [Not now]. The consent is recorded with its wording's version. Without it, the extension behaves as 0.4.0.

**D13. Remove me.** `/remove-me`: a person who never joined pastes their Luma profile link; the page computes the code, deletes ties with it and stores it in a refusal list so it is never kept again. No sign-in needed; nothing is said about whether the code existed.

**D14. Aggregate only.** Behaviour (status changes, check-ins, ties) is read for research and product counts in aggregate (per event, per group, per campus), never as a figure about one person shown to anyone, organizers included. The organizer sees only the expected headcount (`loop-group-attendance-thesis`).

## As built (2026-12-05)

- **Check-in** for an event from a service is `campus_attendance.checked_in_at` ("Did you go?" yes), not an outing's check-in: such an event has no outing. Ties and `timesOut` read both.
- **Names are not kept on the laptop either.** "+ N on Luma" is the guest count the page itself gave (`guest_count`) less the faces shown, so nothing about a guest is stored anywhere but as a code on the server.
- **The week list** adds events from services the person may see (D6); a posted plan shows in "You're going" when the person is in it, not in the week list (its audience rules stay where they are).
- **Ties** are rebuilt whole on each send and each night: fine at pilot size; make it per event when it is not.
- **Suggested groups**: "three shared events, the last within 120 days" stands in for "three in the last 120 days" (the tie keeps a count and a last date, not each date).
- **Consent** is its own pill on `/ext/connect` ("Read my events too"), beside Connect rather than before it; the extension asks `/api/ext/consent` on a Luma page until it hears yes.
- **Events from services are not on the campus list** (`weekListings` leaves out `origin='service'`).

## Risks / Trade-offs

- [Luma changes its page] → selectors in one table; the reader fails closed (sends nothing) when a required field is missing; a test page per reader in the test suite.
- [Luma's guest list carries no stable id] → only guests with an id are sent; if Luma shows none, ties come only from members' own `attendance` and `self`, which still work. Check on the real page before building D2.
- [A wrong merge of two events] → strict rule, admin split, merges logged.
- [Pseudonymous codes are still personal data] → consent, Remove me, deletion, a refusal list, the key kept server-side only and rotatable (rotation re-keys from nothing: codes are rebuilt as members revisit pages).
- [People feel watched] → the consent is plain, the panel says what is sent, "Hide from Loopd" on every row, and nothing about a non-member is ever shown to anyone but the person who could already see them on the service.
- [Invitation-only events leak] → D6 limits a service event to the people going and those who know them; links only to them.
- [Store review] → the data disclosure and privacy answers change; submit after this is built, not with 0.4.0.
- [Cornell's approval] → asked before the Luma reader is turned on for students; until then it runs only for the founder's account.

## Migration Plan

1. Founder runs `supabase/migrations/<date>_cross_service.sql`: `campus_event_link`, `campus_attendance`, `campus_attendance_change`, `campus_tie`, `campus_guest_refused`, `campus_group_suggestion`, `campus_consent`, and `'service'` allowed in `campus_listing.origin`. Additive; safe to run twice.
2. Founder sets `LOOPD_GUEST_KEY` (32 random bytes) in Vercel for Production and Development.
3. Code ships with the readers behind the consent; routes check the new tables exist (`there()`), as before.
4. Extension 0.5.0 loaded from the folder for the founder; then the store item after the privacy answers are updated.
5. Rollback: the extension stops sending the new kinds when the server answers `off`; the tables can stay.

## Open Questions

- Luma, signed in: the `approval_status` values and where the page carries the person's own `usr-` id (D3). Answered: guests do carry stable ids, shown to every visitor.
- The tie bar for "Went to things with you" and the group-suggestion thresholds: start as above, tune after two weeks of real data.
- Cornell's answer on reading Luma.
