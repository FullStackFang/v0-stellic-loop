## Context

The deal page's people sheet (openspec im-in-if, archived 2026-12-11) offers, in Maybe and Bring someone, the parties who said I'm in or a proven Maybe on the same deal (`deckCards`, `lib/campus/pact.ts`), in the order they came. The phone's identity on a deal is a cookie holding the **address the person typed** (`remember`/`known`, `app/deal/[slug]/actions.ts`). A Maybe's picks are queued only once the sender presses a check link (`proven_at`), and matching counts only proven Maybes (`settlePacts`). Invitations are gathered per reader: when one pick is due, every pending pick of that reader goes out together, at most one email per reader per day (`gatherInvites`).

The people graph (openspec people-graph, tie-direction) holds `contact` (one row per email, `cohort` = `emba-nyc-2027`), `contact_tie_mark` (directed hand marks: `organizer` from the Tie map and Guess tabs, `member` from the close-tie game) and `tie_level_v`.

The night is Saturday 2026-12-12, 5:45pm New York (`lib/deal/pledge.ts`). A review on 2026-12-11 (Fable subagent) found that anything personal keyed on a typed address lets anyone act as anyone, and that several parts of the first draft could not be finished safely by Saturday. This design keeps what can.

## Goals / Non-Goals

**Goals (Saturday):**
- A classmate opens their own link and is known, with nothing to type.
- They see the class, ordered by the tie map, and are prompted for their closest people who have not answered.
- Their Bring someone invitations name them and arrive within half an hour.

**Non-Goals (after the night, see the last section):** Maybe without an email; dropping the check on shared links; the class for shared-link visitors; picks as tie evidence; logging what was shown; prompts by email.

## Decisions

### D1. The deal's class is its cohort
`Deal` gains `cohort?: string`; Granny Annie's gets `emba-nyc-2027`. A deal without a cohort is unchanged.

### D2. A personal link is the only way a phone becomes a classmate
- **Sending:** "Email the class their links" on the deal's admin row sends, for each contact of the cohort with no `deal_personal_link` row and not opted out (`campus_pact_optout` by `emailKey`), one email directly through `resendSender()` (the invitation look, one button), and records `deal_personal_link (slug, contact_id, sent_at)`. Not through `campus_pact_mail`: its `kind` check and its non-null `party` would need 60 empty parties. Only while `PACT_MAIL_SENDING` is on. A second press sends nothing new and says how many were sent before.
- **Opening:** the link is `/deal/<slug>/you/<token>`, token = `signed('deal-you:', [contactId, slug])`. A route handler sets an http-only cookie `loopd_you_<slug>` holding the same signed token and redirects to `/deal/<slug>`. A page render cannot set a cookie, hence the route. Opening records `opened_at` on the link row.
- **Proof:** holding the token is the identity. The party (found or created by the contact's address, named with the contact's shown name) gets `proven_at` when the person first presses something on the page with the cookie, not on the GET, so a mail scanner that opens the link proves nothing and acts as no one.
- **Not you?** clears the cookie.
- **Typed addresses:** `known()` keeps reading the typed-address cookie for everyone else. A typed address equal to a contact who was sent a personal link is refused on I'm in, Maybe and Can't: "This address has its own link. Check your Cornell email." Anyone who types an address loads nothing of a classmate's: no picks, no order, no prompt.
- *Rejected:* making a typed address that matches a proven party "known" (the first draft). Anyone could type nat@cornell.edu, see Nat's picks and send named invitations as him.

### D3. The class, for a known classmate only
For a phone with the personal cookie, the deck is every contact of the cohort plus anyone else on the deal, once each, never the viewer. A card is a party (handle = party id) or a classmate with no party yet (handle `c:<contact id>`; a pick creates the recipient party from the contact, address from the directory). Name: preferred name, else the first word of the name, with the last initial when two in the deck share it. Face: `faceOf` the contact id when there is a contact.
Shared-link visitors keep today's deck (people on the page), so the class roster is never served to an unknown phone, and a typed address cannot send to directory addresses.

### D4. The order
For the known classmate `me`: first the people `me` has marked themselves (`contact_tie_mark` source `member`, from `me`) and the organizer's marks touching `me` (either direction), by level, strongest first; then people in, by when they came; then people whose last answer is Maybe; then the rest A to Z. **Never** another person's own answers about `me` (their `member` marks to `me`): those are theirs. No reason, label or level is drawn. The group tier of the first draft is cut for Saturday.

### D5. Your people first
Right after a known classmate says I'm in, Bring someone opens on their people, one at a time: "Lydia isn't in yet", her face, **Ask Lydia** (the pick, as any pick) and **Not now**; then the rest of Bring someone. After Maybe the deck starts with them, with "Lydia too" as usual.
Their people: the first group of D4 at level 2 or 3, at most three, who have not answered on the deal, are not opted out, are not `me`, and whom `me` has not picked. Both ways by construction: an organizer mark between Nat and Lydia puts each in the other's first group.
Logged in `campus_pact_log`: `prompt_shown`, `prompt_ask`, `prompt_not_now`, with the suggested contact.

### D6. What a pick is, frozen on the pick
`campus_pact` gains `kind` (`condition` | `invite`, default `condition`) and `named` (boolean, default false), set when the pick is made: `invite` when the sender is in at that moment, `named` when the sender is proven by a personal link at that moment. They never change after, so a Maybe who later presses Go anyway does not turn their private picks into named ones.

### D7. Naming and timing
- **Invite picks with `named`:** the invitation reads "Nat is in and wants you there", whoever the reader is. `send_after` = now + 10 minutes (the 15-minute run sends it 10 to 25 minutes after the tap). Outside the one-a-day limit, and gathered alone: one email per invite pick. The sheet tells the sender before they tap: "They'll see it's from you."
- **Everything else** (Maybe picks; invite picks from unproven senders): as today. Two-hour wait, close-tie naming, and the one-a-day limit, where a personal-link classmate now counts as proven.
- **Gathering:** `gatherInvites` gathers only picks whose own `send_after` has passed. Before, one due pick pulled every pending pick of the reader with it, so a private Maybe pick could leave early or use up the reader's day.
- The naming rule is read in three places, `gatherInvites`, `inviteView` and `compose`, and all three read `named` from the picks.

### D8. The Maybe flow on shared links is unchanged for Saturday
A shared-link visitor's Maybe still asks for a Cornell email and sends the check email; their picks are queued when they press it, and only then do they count. This is the review's finding 2: an unproven or address-less Maybe is never confirmed or counted by `settlePacts`, `isGoing` or `goAction`. Changing that is after the night.

## Risks / Trade-offs

- [A personal link forwarded to a friend] → the friend acts as the classmate on that deal, including named invitations. The email says it is theirs alone; "Not you?" clears it; each link carries one deal and one person.
- [Classmates who never open their link] → they get today's page on the shared link, and if they type their own address they are sent to their email. The founder sends the links before posting the deal in the class chat.
- [Directory addresses that are not cornell.edu] → `schoolEmail` would refuse them as typed addresses and on invitations. Task 2.3 checks the directory before sending.
- [A named invitation within 25 minutes cannot be taken back after it leaves] → the sheet says it is from them before the tap; Done shows who was asked; the 10 minutes cover a slip.
- [The night is tomorrow] → the migration is additive, and every new path is off for a deal without a cohort; if anything fails, removing `cohort` from Granny Annie's restores today's page.

## Migration Plan

One additive migration: `deal_personal_link (slug text, contact_id uuid references contact, sent_at, opened_at, primary key (slug, contact_id))`, RLS on, grants revoked; `alter table campus_pact add column if not exists kind text not null default 'condition' check (kind in ('condition','invite'))`, `add column if not exists named boolean not null default false`. Existing picks become `condition`, not named: exactly how they were sent. Rollback in the header. One database serves localhost and production. Code checks `to_regclass('public.deal_personal_link')` before offering the button.

## After the night

Kept here so nothing is lost; each needs its own change. Picks, yeses, answers and ticks from Saturday are all in `campus_pact*` with `kind` and `named`, so the later views can read them back.
- **Maybe without an email and without the check on shared links:** needs a pledge by party, and `settlePacts`, `isGoing`, `goAction`, `deckCards` and `expirePacts` reworked for parties with no address.
- **The class for shared-link visitors:** decide whether a public page may list the class by first name; and only identified senders pick directory addresses.
- **Picks as tie evidence:** `tie_evidence_v` branches `pick`, `picked_back`, `accepted`, `came_with`. They must never lower a level: `tie_level_v` takes `coalesce(did, said, …)`, so a `did` at 2 would overrule an organizer guess of 3. Use the greatest across tiers for these kinds. Unproven picks count only after a yes. Tie map tags and "new", as `/demo/mockups-deal-class.html` section 5.
- **Logging what was shown:** `shown`, skip and unpick with positions.
- **The prompt by email** for people known only by a typed address.
- **The group tier** in the order.
- **A limit per client address:** dropped. One bar's wifi is one address for the whole class.
