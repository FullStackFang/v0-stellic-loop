## Context

The deal page's people sheet (openspec im-in-if, archived 2026-12-11) offers, in Maybe and Bring someone, the parties who said I'm in or a proven Maybe on the same deal (`deckCards`, `lib/campus/pact.ts`), in the order they came. Maybe asks a first name and a Cornell email, and picks wait until the sender presses a check link.

The people graph (openspec people-graph, tie-direction) already holds what a better list needs:
- `contact`: one row per email, with `cohort` (`emba-nyc-2027`), name and preferred name. The class directory import fills it.
- `group_contact`: the organizer's placement of contacts in groups.
- `contact_tie_mark`: hand-entered directed levels (`organizer` guesses from the Tie map and Guess tabs, `member` answers from the close-tie game).
- `tie_evidence_v` → `tie_level_v`: every piece of evidence per direction and the level it stands at (did > said > guess). The view's own comment reserves the "I'm in if" branches (named, came with, accepted) for this work.
- The admin Tie map (`lib/people/tie-map.ts`) reads `tie_level_v` with its tier.

The founder will seed the tie map by hand before the demo. Sign-in on a phone at the bar (Cornell's Google with Duo) is the friction to avoid.

## Goals / Non-Goals

**Goals:**
- Offer the whole class on a deal, with no sign-in and no check email.
- One plain order for anyone not identified, so nothing about anyone's ties leaks.
- A personal order, from the tie graph, for people identified by a personal link.
- Every pick, mutual pick, yes and arrival together feeds the tie graph; what was shown and skipped is logged.

**Non-Goals:**
- Sign-in on the deal page. People already signed in to Loopd are not treated specially here.
- Listed events and the extension card (they keep `cardPeople` from im-in-if phase 2).
- Using skips to lower a tie. They are logged for research only.
- Showing students any tie, reason or score.

## Decisions

### D1. The deal's class is its cohort
`Deal` gains `cohort?: string` (`lib/deal/pledge.ts`); Granny Annie's gets `emba-nyc-2027`. The class is the contacts of that cohort. A deal without a cohort keeps today's list. *Alternative:* a group (org/loop) per deal. Rejected for now: the cohort is what the directory already fills, and groups are used for the personal order (D4).

### D2. One deck of people, two kinds of handle
A deck card is a party already on the deal (handle = party id, as today) or a classmate with no party yet (handle `c:<contact id>`). Classmates who are already parties appear once, as their party. The name shown is the contact's preferred name, else the first word of their name, with their last initial when two people in the deck share it ("Priya K.", "Priya S."); the face is `faceOf` the contact id when there is a contact, else the party id, so a person keeps the same animal from list to party. Never an address.
A pick of a `c:` handle creates the recipient party on the deal from the contact (email from the directory, name as shown), not proven. *Alternative:* create parties for the whole class up front. Rejected: 60 empty parties per deal, and a party should mean someone was involved.

### D3. The plain order
For anyone not identified: people in (by when they came), then people whose last answer is Maybe, then the rest of the class A to Z by shown name. The same for every visitor at the same moment. The deck shows one person at a time from the top; the dots search the whole list.

### D4. Personal links and the personal order
A personal link is `/deal/<slug>?you=<token>`, token = `signed('deal-you:', [contactId, slug])`. Opening it sets the deal's cookie to the contact's party (created if needed, `proven_at` set now: the link was sent to that address) and drops `you` from the address bar. From then on the phone is that person.
The personal order: people with a tie level from this contact (`tie_level_v`, `from_id` = me), highest first, then people sharing a group with them (`group_contact`), then the plain order. No reason, label or score is drawn.
The links go out only when the organizer presses "Email the class their links" on the deal's admin row: one email per classmate not opted out, kind `personal` in `campus_pact_mail`, at most once per contact per deal (a new table `deal_personal_link (slug, contact_id, sent_at)`), behind `PACT_MAIL_SENDING`. *Alternative:* the one-tap check email for shared-link visitors. Kept out: it brings back the friction this change removes. A shared-link visitor gets the plain order.

### D5. A party without an address
Maybe asks a first name; the email field is optional. With no email the party is created with `email` and `email_key` null, and the phone's cookie holds a signed party id (`signed('deal-party:', [partyId, slug])`) instead of the email. The cookie format becomes `{ kind, value }`; the old email cookie is still read. With an email given, the party is found or created by `email_key` as today, not proven.
A person with no address learns "It's on" from the page. *Alternative:* require the email. Rejected: the founder asked for the least friction.

### D6. No check, and who is named
Picks are queued at once and wait the usual two hours; `proven_at` no longer gates queuing on deals. The naming rule tightens: a sender is named only when they are proven (personal link, or an account) **and** close to the reader. Everyone else is counted. The prove email and its link stay in the code for listed events' history but are no longer sent for deals.

### D7. Abuse limits without addresses
Each party keeps the three-pick limit. New: at most 3 parties with picks per deal per day from one client address (a keyed hash of the IP, never the IP, in `campus_pact_log`), and each reader gets at most one invitation a day across all senders (existing). The opt-out holds for directory addresses too.

### D8. Picks become tie evidence
`tie_evidence_v` gains branches, each one row per direction with the existing columns, `kind` naming the source:
- `pick` (tier `said`, level 2): sender → picked, when the sender is proven, or once the picked person said yes.
- `picked_back` (tier `said`, level 3, both directions): each picked the other on the same event.
- `accepted` (tier `did`, level 2, both directions): the picked person said yes.
- `came_with` (tier `did`, level 3, both directions): confirmed together and both ticked as came.
Parties map to contacts by email (`contact.email` = party email) or by `contact.person_id`. Unproven picks without a yes are absent from the view, so a typed name cannot draw a tie. The levels are a first guess, kept in one place in the view, to be tuned once the field test has data.
`tie_level_v` already takes did > said > guess, so the organizer's marks stay visible as `guess` and are overruled only by what people did or said. `tie_level_v` gains `kinds text[]` (the evidence kinds behind the level) and `event_keys`, so the Tie map's Picked card can tag each tie with what happened ("picked her · Granny Annie's", "said yes", "came together") in the colours it already uses, and "new" for a tie with no organizer guess. Look: `/demo/mockups-deal-class.html`, section 5.

### D9. What was shown is logged
When the sheet opens, the page logs `shown` in `campus_pact_log` with the order kind (`plain`/`personal`), the first 20 handles in order, and the party (or a device id from the cookie when there is no party yet). Skip, pick, unpick and Done are logged as they are pressed (skip and unpick are new). Nothing in the log is changed or removed.

### D10. Your people first: a prompt, not only an order
Founder's example: Nat and Lydia are best friends, so when either says I'm in or Maybe they should be asked to bring the other.
- **Who:** a person's people on a deal are their strongest ties in `tie_level_v` (level 3, then 2; the higher of the two directions), at most three, who have not answered on the deal (not in, not Maybe, not Can't), have not opted out, and whom the person has not already picked.
- **On the page, for someone identified** (personal link, account, or a phone that knows a proven party): right after I'm in, Bring someone opens on "Lydia isn't in yet" with her face and two buttons, **Ask Lydia** (one tap: the pick, as any pick) and **Not now**; then the rest of Bring someone. After Maybe the deck starts with the same people, with "Lydia too" as usual. No reason is given ("best friends" is never shown); the screen only says she isn't in yet.
- **By email, for someone known only by a typed address** that matches a classmate: the page shows the plain order (a typed address must not reveal anyone's ties), and one email goes to that address: "You're in. Lydia isn't yet. Ask her?", whose button is the person's personal link opening on the prompt. Only the owner of the address sees whom it suggests, and opening it proves them. At most one such email per person per deal, behind `PACT_MAIL_SENDING`, never to an opted-out address.
- **A typed name with no address** gets no prompt.
- **Both ways:** it fires for whichever of the two answers first; if Lydia answers later and Nat still has not, Lydia gets the prompt for Nat. Once Nat asks Lydia, Nat is proven and close, so Lydia's invitation reads "Nat wants you there".
- **Logged:** `prompt_shown` (who was suggested, page or email), `prompt_ask`, `prompt_not_now`, so the research can compare prompted picks with picks from the list.
*Alternative:* tell Lydia directly that Nat is in, without Nat's tap. Rejected: it acts in Nat's name without asking; the tap keeps the invitation Nat's.

## Risks / Trade-offs

- [Someone types a classmate's name and picks three people] → they are never named, their picks draw no tie until a yes, each reader gets at most one invitation a day, and every invitation has "Don't send me these".
- [Clearing cookies to make many anonymous parties] → three parties with picks per day per client address (D7).
- [A personal link forwarded to someone else] → the forwarder's friend acts as them. The link only carries one deal and one person; acceptable for a class event. The admin can see each personal link's use in the log.
- [The plain order puts A-names first in the one-at-a-time deck] → people in and Maybe go first; the dots search covers the rest. The mockup tests it.
- [The levels for picks are guesses] → kept in the view, tuned later; the organizer's marks are never overwritten.
- [Emailing the whole class] → one email per classmate per deal, only on the organizer's press, behind the switch.

## Migration Plan

One additive migration: `deal_personal_link`; `tie_evidence_v` and `tie_level_v` replaced with the new branches and the `kinds`, `event_keys` columns (same columns otherwise, so `tieMap` keeps working). Rollback: drop the table and re-run the views from `20261212100000_tie_direction.sql`. One database serves localhost and production, so the migration is live everywhere when run. Code reads `to_regclass` before using the new table, as the pact code does.

## Open Questions

- Do people signed in to Loopd count as proven on a deal page (named to close ties) without a personal link? Default: yes, when their account's verified email matches the party's.
- Should the personal-link email also carry the deal's facts (it is the first email many classmates get from Loopd)? Default: yes, the invitation look with "Your link" as the one button.
