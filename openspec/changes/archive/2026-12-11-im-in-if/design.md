## Read this first (2026-12-10)

D0b (the mechanic) and D0c (the email) are the founder's decisions and win over every other section. The sections written before them are kept for the engine's shape; for phase 1 read them with these changes:

- **No wording choice and no wording test.** D6 is not built. `campus_pact` has no naming choice; `campus_pact_invite` holds, in place of the wording columns, which senders the email named and how many it counted. No `pact-wording.ts`, no `drawOne`, no `PACT_WORDING_ARMS`, no research line. The switches are `PACT_MAIL_SENDING` and `PACT_MAIL_WAIT_MINUTES`.
- **Who is named comes from close ties**, not from a choice. D7's rule stands with "the wording is `named`" read as "sender and reader are marked close".
- **Nobody types a friend's name or address on a deal.** D0's "Names are typed", D4's ten-a-day limit and D9's deleting of typed addresses are phase 2.
- **One invitation email per reader per event**, after the wait, covering every pick due (D0c). So the mail queue's invitation row is per reader and event, each pick carries its own `send_after`, and the link's token carries the reader's party and the event. One answer on the page answers every pending pick of that reader.
- **"Any one of them"** (D0b): D5's step 2 removes a person only when none of the people they added is in the set. No `min` in phase 1.
- **The answer page (D11)** shows the nudge line, I'm in and Not this time; after a yes it links to the deal page, where Maybe is how the reader picks people of their own.
- **The export (D12)** is counts, split by whether the email named a sender.
- **On screen the feature says Maybe and "I'd go with…"**, never "I'm in if…".

## Context

What exists and is reused:

- **The card** (`extension/card.js`, `content.js`, `worker.js`) on Luma, Posh, Eventbrite and CampusGroups event pages. The person is the owner of the extension's token (`personOfToken`); the event is the listing whose link matches the page (`recognised` in `lib/campus/ext.ts`).
- **Who you know**: `knownTo`, `timesOut`, faces through `facesOf`.
- **Go with N** (`goWith`, `resettle`, `settle` in `lib/campus/intents.ts`): a number as a condition, on a feed event's want and plan. Today the card shows it in place of "I'm in" on feed events.
- **Email**: `lib/email/resend.ts`; the want emails (`lib/campus/intent-mail.ts`) with a queue table, a 15-minute run (`/api/cron/intent-mail`), four attempts, signed links that need no sign-in, and a confirm page before a link acts (`LINK_ASK`).
- **A random arm drawn once and stored**: `pickArm`.
- **Attendance** for people with accounts: `campus_outing_member.checked_in_at`, `campus_attendance`.

- **The deal page** (`app/deal/[slug]`, `lib/deal/pledge.ts`): the real Granny Annie's page, `/deal/granny-annies`. No sign-in: a typed Cornell email says I'm in (`deal_pledge`), a cookie remembers it on the phone, the page shows only a count and animal chairs, never names. The deal goes on at 20 and opens the back room at 40.

Constraints: one database serves localhost and production; the founder runs migrations by hand; nothing is pushed or deployed by the builder; look changes go through a mockup first.

## Goals / Non-Goals

**Goals:**
- The eight "done when" points of the brief.
- A pilot that can be switched on in two steps: sending, then the random wording.
- Nothing that weakens what the extension promises to send.

**Non-Goals:**
- SMS, WhatsApp, payments, prediction, swipe screens, guest lists for outsiders, a mobile app.
- A valid comparison of Go with N against named people (see Risks).
- Reminders. One invitation message per named person, never repeated.
- "I'm in if…" on an event Loopd does not list yet (see D2).

## Decisions

### D0. The deal page first, the card second
The pilot event is Granny Annie's (Saturday December 12 2026, 5:45pm), on `/deal/granny-annies`. The engine (parties, pacts, matching, wording, mail, log, export) is written once, keyed by an **event key**: `deal:<slug>` or `listing:<uuid>`. Phase 1 puts it on the deal page; phase 2 puts the same engine behind the extension card. D2, D10 and the Go with part of D5 are phase 2 only.

What the deal page changes:
- **Identity is a typed Cornell email**, for senders and friends alike (`schoolEmail`). A friend who says yes becomes a pledge, and a pledge needs a Cornell address, so a friend's address must be one too.
- **Names are typed.** The sender types their own first name (for "Show my name" and "It's on") and each friend's.
- **The sender proves their address.** Anyone can type any Cornell email, so without a check a stranger could send "Sam will go if you do" as Sam. After saving, the sender gets one email, "Send your invitations", and the invitations are queued only when they press it. *My call: it costs one tap and keeps the first guardrail true. The existing plain I'm in stays unchecked, as today.*
- **Going = a row in `deal_pledge`.** A confirmed person is pledged by the engine. Until then they are not in "N in" and have no chair, so the page shows nothing about who named whom.
- **No Go with N** on a deal: the deal's own 20 and 40 are the page's thresholds, not a person's condition.
- **The group wording** uses the deal's school name ("Someone from Cornell will go…"), true for any sender whose Cornell address is proven. `Deal` gains `school: 'Cornell'`.
- **Can't** writes a commitment for the typed address; nothing else changes.
- **The buttons:** I'm in keeps today's one-field form. I'm in if… opens the longer form in the same deal card, at a fixed height, with nothing pushed down the page.

### D0b. The mechanic the founder picked (2026-12-10)
Round 1 of the mockup put a form in the deal card (Chairs, Ticket, One sentence) and was rejected as cluttered: "think Tinder". Round 2, look A with his two additions, is picked. `public/demo/mockups-im-in-if.html` shows it on a saved copy of the live page.

- **Three pills** in the deal card: I'm in, Maybe, Can't. The email field leaves the card; a press comes first.
- **The words** (2026-12-10): the sheet is headed "I'd go with…", not "I'm in if…". After sending, the page says "Maybe · You'd go with Priya, Sam or Dev". It is still a promise: the first yes makes it on and counts the sender. Softer words such as "I'd be more likely to go if…" or "I'd like to go with…" promise nothing, so with them a friend's yes could not put the sender in; they are not used.
- **Maybe opens a sheet**, one person at a time: Skip, or "[Name] too". Swiping does the same as the two buttons.
- **A tab for each person added**, along the top of the sheet. Pressing a tab shows that person again, to take them off.
- **The dots** at the end of the tabs: search by name; "Someone not here yet" (a link to send them); "Say it your way" (one typed line).
- **Done** from the first person. Then one field, the sender's Cornell email, and Send. (The mockup's "Sent as" pill is gone: D0c decides who is named.)
- **No "how many it takes".** He removed it: the people tapped are the people they want to go with.

What this changes in the decisions below (they are otherwise unchanged):
- **The rule is "any one of them"** (*my reading of his words; he has not said "any" or "all"*): a person is confirmed when at least one person they added is in. D5's step 2 becomes "remove anyone who added people none of whom is in the set". Two maybes that name each other confirm each other, which is "pick your people, and it only shows when they pick back". The brief's chain test still passes.
- **The invitation line is true as written** for every person added, so D6's "true ending" is needed only for a Go with number in phase 2.
- **Nobody types a friend's address on a deal page.** The deck is the people who already said I'm in or Maybe on this deal, and Loopd holds their addresses because they gave them. Anyone else gets a link the sender shares. So D9's deletion of typed addresses, and the ten-a-day limit, apply to phase 2 only. A shared link carries no wording from Loopd in the sender's own message; the wording test counts only invitations Loopd sent.
- **"Say it your way"** is stored as the person's words and shown to them and the organizer. Loopd acts only on people and on the deal's own numbers; it does not pretend to check anything else.
- **The limit stays three** people waiting or accepted per sender per event, from the brief.
- **The brief's "no swipe-style interfaces"** is overridden by the founder for this sheet.

Still needed before the page work (Open Questions): where first names come from, and whether the deck may show them.

### D0c. The invitation email (founder, 2026-12-10)
The email is built and previewed from the real template: `lib/campus/pact-mail.ts`, `npx tsx scripts/pact-mail-preview.ts`, `/demo/mockups-im-in-if-email.html`. These replace D6's wording arms and D9's "one message per pick" for the deal page.

- **In the manner of Luma's invitation, one phone screen, no logo** (approved; lime ticket versions were rejected as low quality). A white page with no card: a grey lead-in over the event's name ("Maya wants you at / Innovation Wrap Up"), the event's picture as a small rounded square, two rows of facts each led by a small tile (the date; the count, the one lime thing), two rounded-rectangle answers, two small pills (Privacy, Don't send me these).
- **A nudge, not a condition.** "Maya wants you there." It never says "if you do". The subject is that sentence; the event is the preview line and the stub.
- **Real names, only for close ties.** A sender is named to a reader only when the two are marked close (`contact_tie.strength = 3`, matched by email). Anyone else is "Someone", or counted: "Maya and 2 others want you there", "3 people want you there". The caller passes `{ names, others }`; the template is never handed a name it may not show.
- **A wait of two hours, then one email.** A pick is not sent when it is made. It waits two hours (`PACT_MAIL_WAIT_MINUTES`, default 120); everyone who picked the same reader for the same event in that time arrives as one email. A sender who takes a person off before then sends nothing. *My calls, not his words:* at most one invitation email per reader per event per day; a pick made less than three hours before the deadline skips the wait; picks made after a reader's email went out wait for the next day's email or show on the page.
- **No wording test.** With real names and one sentence there are no arms to draw, so `PACT_WORDING_ARMS`, `pickWording` and the research line in the email are out of phase 1. The research line returns with the test.
- **The mechanic underneath is unchanged** (*my reading*): the sender still said "I'd go with…", and the reader's yes still confirms both. Only the email's sentence is softer.

### D0d. I'm in → Bring someone (founder, 2026-12-10)
"If someone clicks I'm in, they miss the opportunity to invite others… if it's a maybe, it's a different signal of I'd go if." He loved `public/demo/mockups-im-in-invite.html`.

- **One sheet, two signals.** I'm in and Maybe open the same people sheet. After I'm in the pick is an invitation ("I'm going, come"): the sender counts at once and the reader's yes counts only the reader. After Maybe it is a condition ("I'd go if you go"), as D0b.
- **The sheet opens by itself after I'm in**, after the one field: tab "You're in · 13th", headline "Who should come with you?", Done always there.
- **The link first**, shown as the text it sends ("I'm in for Innovation Wrap Up… 13 so far, and at 20 it's 2 drinks for $12. Coming?") with Messages, WhatsApp, Copy link. The link carries the sender, so the page it opens can say "Maya is in and wants you there": she sent it herself. Loopd's own emails keep D0c's close-tie rule.
- **Then the people who said Maybe**, under "tell them you're in". Picking them queues the same nudge invitation, with the same wait, limits and proof of address. Someone in is never offered (there is nothing to ask).
- **Back on the page:** "You're in · 13th. Asked Priya and Dev, and sent your link", with Bring someone and Can't.
- **In the Maybe sheet**, someone already in carries "In already · pick her and you're in now".
- In the engine a pick from a going sender is the same `campus_pact` row; matching already never removes a going person, so nothing in D5 changes. The sender's commitment is `in`, not `maybe`.
- Open Question 2 is answered: the "Send your invitations" email stays.

### D1. Name in code: `pact`
"Picks" is taken by the weekly three events (`lib/campus/picks.ts`, the panel's "picks"). Tables are `campus_pact_*`, the library is `lib/campus/pact.ts`. On screen the feature never says "picks": the button is "I'm in if…", the list is headed "Who makes it a yes?".

### D2. Where it is offered (phase 2, the card)
"I'm in if…" works on any event Loopd lists (feed event or posted plan) whose page the card recognises.
- **Members-only CampusGroups event** (the card's answer has no listing and no `listed`): the button is off, with the line "Members-only events stay on your laptop, so nobody can be asked." Nothing is sent.
- **An event Loopd has not seen on the other sites**: the button is off, with "Press I'm in first to add this event to Loopd." *My call, to keep the pilot small: posting a plan from a page puts the poster in it, which is not what "in if" means.*

### D3. People in a pact: parties
A named person is either someone with an account or a typed name and email. Matching needs one identity for both, so each is a **party** on one event:

`campus_pact_party(id, event_key, person_id null, email null, email_key null, name null, proven_at null, created_at)` — exactly one of `person_id` or `email`/`email_key` at creation. On a deal every party is an email. `proven_at` is set when the party pressed a link sent to that address (the sender's "Send your invitations", or a friend's answer).

In the tables below, "listing" means the event key.

- `email_key` is an HMAC of the lower-cased address under the server secret. Two senders typing the same address reach the same party, so chains through a guest work.
- A typed address that belongs to an account is not looked up. *My call: it avoids a new reverse lookup at the sign-in provider; the guest answers by link either way.*

### D4. Tables (one migration, all additive)

| Table | Holds | Brief's name |
|---|---|---|
| `campus_pact_party` | D3 | — |
| `campus_pact` | listing, sender party, recipient party, naming choice (`named`/`anonymous`/`best`), status (`pending`/`accepted`/`declined`/`expired`/`released`), source (`card`/`link`), created | picks |
| `campus_pact_invite` | one per pact: wording key, how chosen (`fixed`/`random`/`default`), the keys it was drawn from, the line as sent, how many other conditions the sender had, channel `email`, queued, sent, opened, answered, answer | invitations |
| `campus_pact_commit` | listing, party, type (`in`/`in_if`/`cant`), source (`card`/`panel`/`link`), at — a row per change, never updated | commitments |
| `campus_pact_match` | listing, at, and per confirmed party the conditions that held: `[{kind:'people',source:'card'},{kind:'count',n:3,source:'panel'}]` | matches |
| `campus_pact_attendance` | listing, party, showed, how (`tick`/`check_in`), by, at — a row per change | attendance |
| `campus_pact_log` | every state change: kind, pact or party, at | event_log |
| `campus_pact_mail` | the queue: party, kind (`invite`/`on`/`declined`/`expired`), pact or match, claimed, sent, attempts, last error; unique per (party, kind, subject) | — |
| `campus_pact_optout` | `email_key`, at | — |

`campus_pact` and `campus_pact_invite` keep a current status for reads; every change also lands in `campus_pact_log`, which is the history. Rows made in testing carry `trial=false` as wants do, and the export leaves them out.

Limits, enforced in the library and by unique indexes:
- at most three pacts per sender per event that are `pending` or `accepted`; a declined, expired or released one frees its place (that is what makes "Pick someone else" possible);
- never a second pact from the same sender to the same recipient on the same event, so never a second message;
- at most 10 typed addresses per sender per day. *My call, against misuse of cold email.*

### D5. Matching
One pure function, tested alone:

`confirmed(parties) → Set<id>`, where each party is `{ id, going, names: id[], min: number | null }`.

1. Start with everyone who is going, plus everyone who said yes or yes-if.
2. Remove anyone who named a party not in the set.
3. Remove anyone whose `min` is larger than the size of the set.
4. Repeat 2 and 3 until nobody is removed. Who remains is confirmed.

- `going` = on a deal, a row in `deal_pledge`; on a listing, already in an outing (plain "I'm in", or settled earlier), or a guest who said yes and named nobody.
- A sender whose address is not proven yet (D0) is not in the starting set, and their invitations are not queued. Going people are never removed: as in `resettle`, the rule only adds.
- `min` is the person's Go with N on this event, when they hold one. So **a person with both is confirmed only when both hold**, in the same pass. The match row records each condition with its source.
- A released, declined or expired pact is not a condition any more.

It runs inside one transaction with the listing locked, after every answer, press and expiry (`settlePacts(q, listingId, now)`).

How it meets the Go with rule:
- `resettle` gains one filter: a person with a live named condition on the plan's listing is left out of its `can` list. They are settled by `settlePacts` only.
- After `settlePacts` adds people it calls `resettle` for the event's plan, and after `resettle` adds people it calls `settlePacts`, until neither adds anyone. Each round adds at least one person, so it ends.

On a deal, confirmed people are pledged (`pledge`), in the same transaction. On a listing, confirmed people with accounts are put in one outing on the listing (the plan's outing when the event has a want, else the outing one of them is already in, else a new one), through the same insert `resettle` uses. Guests are in the match row only.

**Someone already going.** When A names B and B is already going, A's condition holds at once. B is sent no invitation (there is nothing to ask), no wording is drawn, and the pact does not count in the experiment. B sees A as going the way anyone in the app does. *My call.*

### D6. The wording
`lib/campus/pact-wording.ts`:

- `VARIANTS`: a list of `{ key, allowed(context), line(context) }`. Adding one (for example a count) is one entry; `allowed` is where "only when true" lives.
- `allowedFor(choice, context)`: `named` → `[named]`; `anonymous` → `friend`, plus `group` when a group name exists; `best` → all that are allowed.
- `pickWording(allowed, random)`: equal chance among `allowed`. `pickArm` and `pickWording` share one small `drawOne(options, random)` in `intents.ts`; `pickArm` keeps its behaviour and its tests.
- With `PACT_WORDING_ARMS` off, "Whatever works best" sends `named`, stored as `default`, and is left out of the export's counts.

The draw happens when the invitation is queued, in the same transaction as the pact, and is stored with the allowed keys and the exact line.

**The group.** On a deal it is the deal's school (D0). On a listing, a group name exists when sender and recipient are both members of the same Loopd group with at least five members. A typed friend has none. *My call: "Someone from [a group of three]" names the sender.*

**Only true statements.** "Sam will go if you do" is false when Sam also named two others or holds a Go with number. So every variant gets the same true ending when the sender has other conditions: "…if you and 2 others do", "…if you do and at least 4 go". The number of other conditions is stored on the invitation so the analysis can hold it constant.

### D7. An anonymous sender
- The pact row holds the sender; the invitation holds only the wording key and the line.
- Everything the recipient can reach (the email, `/if/[token]`, its actions' answers, the token itself) is built from one read, `inviteView(token)`, that selects the sender's name only when the wording is `named`. The token carries the pact's id, signed, and nothing else.
- **After the recipient's yes:** names are shown only in "It's on", to the people confirmed together. Until then the page says "You're in. We'll tell you when it's on." This follows the brief's "private until the other person also says yes". See Open Questions.
- The test: for wordings `friend` and `group`, with a sender whose name is a unique string, that string is absent from the email (subject, text, HTML, headers), the page's HTML, the token decoded, and every JSON answer of the page's actions, before and after a yes that does not yet confirm.

### D8. Email
`lib/campus/pact-mail.ts`, in the shape of `intent-mail.ts`:
- `campus_pact_mail` is a second queue, because `campus_intent_mail` requires a person and a plan and a guest has neither. `drainPactMail` reuses the claim, attempt and give-up rules, and is called from the same cron route after `drainIntentMail`, with the same `Carrier`.
- The signing code in `intent-mail.ts` is exported as `signed(prefix, parts)` / `readSigned(prefix, token)`; pact links use the prefix `pact-link:`. Existing tokens stay valid.
- A link in an email never acts on a GET: it opens a page with one button, as `LINK_ASK` does, so a mail scanner cannot answer for someone. `opened` is the first GET and is only a rough number.
- On a deal there is one more kind, `prove` (to the sender: "Send your invitations"), and addresses come from the party row, not the sign-in provider.
- Kinds: `invite` (to the named person), `on` (to each confirmed party), `declined` and `expired` (to the sender, with Go anyway; declined also has Pick someone else, which opens the event's page).
- Every message to a named person has "Don't send me these", also as the `List-Unsubscribe` header. Pressing it stores the `email_key` in `campus_pact_optout` (or a flag for a person with an account). A later pact to that address is saved, nothing is sent, and it ends as "No answer". *My call: telling the sender "they opted out" would say something about the friend.*
- `PACT_MAIL_SENDING` off: rows queue, nothing is sent.
- Accounts' addresses come from `clerkEmailOf`, as today.

### D9. The deadline and deleting addresses
- For Granny Annie's the deadline is Saturday 2:45pm New York time.
- A sender who never proves their address: their friends' addresses are deleted at the same deadline, and nothing was ever sent to them.
- A pact expires three hours before the event starts, in the 15-minute run. *My call: "Go anyway" is still useful then.* An event that starts sooner than three hours from now expires at its start.
- On expiry unanswered: the party's `email` and `name` are set to null if no other live pact points at it. The `email_key` goes too. The invitation row keeps its wording and outcome.
- A guest who answered keeps their address until 30 days after the event (for "It's on" and the tick list), then it is removed the same way. *My call.*
- The sender is told "No answer from [name]" with Go anyway.

### D10. The card and the extension's sends
- `ExtAnswer` gains `pact`: whether "I'm in if…" is on, the reason when off (D2), the person's live named people and their states, and their Go with number when held (shown as a strip, as today).
- New route `/api/ext/if`, behind `handleExt`'s origin and token checks: `GET ?url=` the people to offer (those known to the person, most-seen first, at most eight, each with a handle that only works for that person and event); `POST { url, names: [{ handle } | { name, email }], choice }` to save; `POST { url, cant: true }` for Can't.
- `worker.js` `outgoing` gains kinds `if-list`, `if-save` and `cant`, with the same strict shaping: an email must look like one and be at most 254 characters, a name at most 80.
- Can't on any listed event writes a `cant` commit; on an event with a want it also does what `cantGoWith` does.
- The card drops the Go with stepper (`stepping`, `on.go`, `on.step`, `on.stepper`). `on.cant` stays.

### D11. The answer page, `/if/[token]`
A public page, phone first: for a deal in the deal page's own look (`app/deal/deal.css`), for a listing in the ticket-card look. After a yes on a deal the page links to the deal page, and the phone remembers the address as the deal's cookie does. It shows the event (title, time, place), the invitation line, **Yes, I'm in**, **Not this time**, the research line with a link to `/privacy`, and "Don't send me these". After yes: up to three of their own people by name and email, with the same three reading choices, then the confirmation. Server actions take the token; no session.

### D12. Ticks and the export
An admin page per event lists everyone who committed (for a deal, every pledge and every party; for a listing, accounts and guests) with a tick. Check-ins already recorded for accounts are shown as `check_in`. `GET` of the CSV gives one row per wording: sent, opened, yes, confirmed, attended, counting only invitations whose wording was `random`; a second block gives the same for `fixed`.

### D13. Readiness and switches
`pactReady(q)` checks the table exists, like `extReady`. Before the migration the card's answer has no `pact` and the extension shows today's buttons, Go with included. Switches: `PACT_MAIL_SENDING`, `PACT_MAIL_WAIT_MINUTES`.

### D14. Phase 2 as built (2026-12-10; card: `public/demo/mockups-im-in-if-card.html`, founder: "this is good")
The card takes the deal page's mechanic, not the first plan's "I'm in if…" with reading choices. *My calls, where the plan above was silent or older:*
- **No reading choice, no wording draw.** As on the deal page, an invitation names a sender only for a close tie, and close ties are found by address. Card senders have accounts and no address on the party, so a card invitation counts its senders and never names them.
- **Accounts are proven at once.** Pressing on the card signed in is proof, so no "Send your invitations" email; picks wait the usual time and go out.
- **Account addresses are asked for only when an email goes**, from the sign-in provider (`clerkEmailOf`), through the same queue; a provider that cannot be asked leaves the row to try again.
- **Going on a listed event:** an account in an outing on it; a typed friend once they are in a match and have not said Can't. A confirmed account goes into the event's plan outing when it has one, else the outing of a pick already going, else as I'm in does.
- **A number counts everyone going on the event**, parties or not, the same set the match works on.
- **I'm in on an event people go with** puts the person straight into its plan's outing (`imIn` refuses those events). Go with stays on the side panel only.
- **"Don't send me these" for an account** is kept under a key made from the person's id, in the same table.
- **The answer page** for a listed event uses the deal page's look and links to the event's own page (its Luma or CampusGroups link). The ticket-card look of D11 is not built.
- **Ticks and the export** stay on deals; listed events have check-in.
- **Lock order:** on a listed event the plan's row is locked before the pick lock, as `resettle` does, so a pick and a plan answer at once wait instead of deadlocking.

## Risks / Trade-offs

- **Two days to Granny Annie's.** Phase 1 is the mockup, one migration, the engine, four emails, two pages and the tests. It is tight for Saturday, and sending needs Resend set up for production → phase 1 is cut so it stands alone; if it is not walked end to end by Friday night, Saturday runs on today's page.
- **The deal page files have another session's uncommitted work** (`page.tsx`, `form.tsx`, `deal.css`, `pledge.ts`) → phase 1's page work starts after that lands; the engine and its tests do not touch those files.
- **A typed address is not proof of who typed it** → the sender's "Send your invitations" link (D0).
- **The IRB check will not fit before Saturday** unless it is already done → `PACT_WORDING_ARMS` stays off; Granny Annie's then tests the flow, not the wording.
- **Go with N is used less once it leaves the card** → the pilot's data cannot compare a number against named people. Said in the proposal and repeated at the top of the export.
- **Cold email to typed addresses** can hurt the sending domain → one message, no reminders, the daily limit, the opt-out in the header, sending behind a switch.
- **The wording test on students without review** → both switches stay off until the IRB check; the research line is on the sender's screen and the answer page from day one.
- **Two settle rules calling each other** → one pure function holds the combined rule; `resettle` only gains a filter; a test covers a person with both conditions in each order.
- **A small group gives the sender away** → the five-member floor (D6).
- **A guest and an account can be the same human** → they would count as two. Accepted for the pilot.
- **The store listing changes what is collected** (a friend's name and email) → Chrome's form answer for personally identifiable information becomes yes, limited. The founder resubmits.

## Migration Plan

1. Merge with the feature dark: no migration, no `pact` in the card's answer.
2. Founder runs the migration once (it serves localhost and production).
3. Founder walks it on localhost with two browsers, sending off (rows queue and can be read).
4. `PACT_MAIL_SENDING=on` for a walk with real addresses the founder owns.
5. After the IRB check: `PACT_WORDING_ARMS=on`.

Rollback: both switches off; the migration's header carries the drop statements. Go with on the card comes back by reverting the card commit.

## Open Questions

1. **After a yes, may the recipient learn an anonymous sender's name in "It's on"?** The plan says yes, at confirmation only (D7). If the answer is never, "It's on" reads "you and a friend" for that sender, and the test extends to the confirmation email and page.
2. ~~Is the sender's "Send your invitations" email (D0) acceptable for Saturday?~~ Yes (founder, 2026-12-10).
2b. **Names for the deck.** The page holds only emails today. The deck needs a first name from everyone who says I'm in or Maybe (one more field at the last step), and it shows those names, inside the sheet, to anyone who presses Maybe. Today the page shows only a count and animals. Is that acceptable?
2c. **"Any one of them"** is my reading of "the people they want to go with" (D0b). If he means all of them, D5 goes back to the brief's rule and the invitation line needs its true ending.
3. The three-hour deadline, the 30-day keep for guests who answered, and the five-member floor are my numbers.
