## Why

People often go to an event only if a certain friend goes. Today a person can say "I'm in" or "Go with N" (a number), but not "I'm in if Sam is". The pilot adds that, and uses it to learn which invitation wording gets a yes and a show-up.

## The pilot event

The first place this runs is the real Granny Annie's page, `/deal/granny-annies` (Innovation Wrap Up, Saturday December 12 2026, 5:45pm, Roosevelt Island). That page has no sign-in: a person types a Cornell email and says I'm in. So the build comes in two phases:

- **Phase 1, the deal page.** Everything in the brief, on `/deal/[slug]`, with typed Cornell emails as the only identity. This is what Granny Annie's uses.
- **Phase 2, the extension card.** The same engine behind the card on Luma, Posh, Eventbrite and CampusGroups pages, with people tapped from who you know, and the Go with N rule.

## What Changes

The mechanic and the email below are what the founder approved on 2026-12-10 (design D0b, D0c). Mockups: `/demo/mockups-im-in-if.html` (look A) and `/demo/mockups-im-in-if-email.html`.

### Phase 1 · the deal page

- **Three pills** in the deal card: I'm in, Maybe, Can't. The email field leaves the card; a press comes first, one field after.
- **Maybe opens a sheet headed "I'd go with…"**, one person at a time (Skip, or "Dev too"). Each person added becomes a tab along the top. A dots pill at the end of the tabs opens a search by name, a link for someone not here yet, and a line to say it your own way. Done from the first person; at most three.
- **No "how many it takes".** The people tapped are the people they want to go with; one of them being in is enough.
- **The people shown** are those who already said I'm in or Maybe on the same deal. Nobody types a friend's address; anyone else gets a link the sender shares.
- **The invitation email is a nudge**: "Maya wants you there", never "if you do". It follows Luma's invitation: a white page, a grey lead-in over the event's name, the event's picture, two rows of facts, two answers. No logo; one phone screen.
- **Names only for close ties.** A sender is named only to a reader they are marked close to; otherwise "Someone", or counted ("Maya and 2 others").
- **Invitations wait two hours** and arrive as one email per reader per event; a pick taken back in that time sends nothing; at most one a day.
- **A yes** from any of them makes it on for both, each is told once ("It's on"), and the page count rises. **A no** tells the sender once, with Go anyway and Pick someone else.
- **Out of phase 1:** the wording test (named / friend / group) and its research line, since there is one sentence and real names. They return together.

### Phase 2 · the extension card (unchanged from the first plan; to be reworded to Maybe when it is built)

- **BREAKING**: "Go with N" leaves the card. It stays in the side panel and on the campus page.
- On a members-only CampusGroups event, "I'm in if…" is off, with one line saying why.
- The extension's spec, README and store listing gain the line about typed friend emails.

Not in this build: card payments, SMS or WhatsApp, turnout prediction, swipe screens, the full guest list for outsiders, a mobile app.

**Known limit of the pilot:** once Go with N leaves the card it will be used less. A comparison of "a number" against "named people" from this pilot's data is not valid. (Granny Annie's has no Go with N at all.)

**Before real users:** the wording test sends different messages to different people and records what they do. The random draw and sending are two switches, both off by default. The random draw stays off until the design has been checked with Cornell's IRB. Granny Annie's is two days after this plan was written: unless that check is already done, Saturday runs with the draw off, and gives no wording data.

## Capabilities

### New Capabilities
- `im-in-if`: naming people as a condition for going, the invitation and its answer page, matching, the wording test, typed friend emails, attendance ticks and the export; on the deal page and in the extension card.

### Modified Capabilities
- `go-with-people`: (phase 2) Go with is no longer offered in the card; a person holding both a number and named people is confirmed only when both hold.
- `extension-panel`: (phase 2) the list of what the extension sends gains the people named in "I'm in if…" and the Can't press on any event.

## Impact

- **Deal page (phase 1):** `app/deal/[slug]/page.tsx`, `form.tsx`, `actions.ts`, `app/deal/deal.css`, `lib/deal/pledge.ts`. These files have uncommitted work from another session today; the build waits for it or goes after it.
- **Server:** new `lib/campus/pact.ts`, `pact-mail.ts`, `pact-wording.ts`; `lib/campus/intent-mail.ts` (signing helper exported), `lib/campus/intents.ts` (`pickArm` shares its draw; in phase 2 `resettle` skips people whose named people are not in), `app/api/cron/intent-mail/route.ts` (also drains the new queue).
- **Routes and pages:** `/if/[token]` (answer page, no sign-in), `/api/if-link/[token]` (confirm my address, go anyway, stop emails), an admin page for ticks and the CSV. Phase 2: `/api/ext/if`.
- **Extension (phase 2):** `card.js`, `content.js`, `worker.js`, `README.md`, `STORE.md`.
- **Database:** one migration, `campus_pact_*` tables, run by hand by the founder. Code runs before it with the feature off.
- **Email:** Resend, already here. New env switch `PACT_MAIL_SENDING` (off by default) and `PACT_MAIL_WAIT_MINUTES` (120). Sending needs `RESEND_API_KEY`, a from address and `NEXT_PUBLIC_APP_URL` on https, as the want emails do.
- **Naming:** "picks" already means the three weekly events in the side panel (`lib/campus/picks.ts`). In code this feature is `pact`; on screen it never uses the word "picks".
