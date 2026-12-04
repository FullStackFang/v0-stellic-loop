## Why

Pilot 1 tests whether groups form and keep meeting, but members need something to form around. Wants alone ask them to invent plans. Events are already happening across Cornell, on CampusGroups, events.cornell.edu and club Luma pages, but each school and each club has its own calendar, and nothing puts them in one list with "who'd go with me". Loopd already reads calendar feeds and already decides who is going by each person's own minimum. This change joins the two, so any event can become a plan that goes when enough people are in.

On 2026-12-04 the founder chose the browser first. The Loopd extension (`loopd-browser-extension`, built 2026-11-24) is the pilot's main surface: it is easier than a phone app, and it sits on the pages where students already find events. Cornell has approved reading CampusGroups pages while the student is logged in. The founder reviewed the mockup `public/demo/mockups-events-across-cornell.html`. The "browser coordination copilot" spec is taken in here, with two choices made: standing rules suggest and one tap commits, and the model on the laptop is Chrome's built-in one.

## What Changes

- **One feed across Cornell's schools (server).**
  - Campuses get a `family`. Cornell Ithaca, Cornell Tech and a new Weill Cornell campus form one family.
  - More feeds are added: each school's CampusGroups calendar, the events.cornell.edu calendars and club Luma calendars.
  - The extension reads the week's events across the family from one API, filtered by school, day and tag.
- **A model reads each new event once (server).**
  - It fills in the kind, tags, whether the event is open to anyone, and a place guessed from the text, each with a confidence.
  - Sure readings show without review. Unsure ones wait in admin › Events, with the guesses as pills.
  - It sits behind `EVENT_READER_MODEL=on`.
- **Places seen on logged-in CampusGroups pages.** When a student opens a CampusGroups event page while logged in, the extension reads the room shown there.
  - For an event Loopd lists as open to everyone, it sends that room to Loopd, which fills in the place for everyone. This beats the model's guess but never overrides a place set by hand.
  - A members-only event stays on that student's laptop and shows only in their own panel.
- **Go with people.** On any event in the panel, in the card on an event's page, or on the campus page, Go with puts the event on the existing threshold engine.
  - Each event gets one want and one plan. Each person's minimum is private and defaults to 2.
  - The card's "I'm in" becomes Go with.
- **The side panel.** The extension gets a Chrome side panel with:
  - this week across Cornell, with filters;
  - your three picks, each with one line of why;
  - your standing rules;
  - Go with on each event;
  - a link out to each event's own page.
- **Picks: scored on the server, checked against your calendar on the laptop.**
  - The server ranks your candidates with a fixed score: tags you keep, what you went to, who you know, and your wants.
  - With the student's permission, the extension reads Google Calendar free/busy in the browser. Busy events drop out of the picks.
  - The calendar never leaves the laptop.
- **Standing rules, suggest only.**
  - A student types a rule ("Thursday AI mixers if 3 go and I'm free"). Chrome's built-in model turns it into a structured rule, which is kept on the laptop.
  - Events matching a rule go to the top of the panel with one-tap Go with. Nothing is committed without the press.
  - Loopd records each match and whether it was tapped, to learn how often an automatic commit would have been accepted.

Not in this change:
- reading email (Pulse);
- contacts;
- automatic commits;
- a downloaded model;
- a new events page in the web app. The campus page gets Go with on feed events, so phone users are not left out, but the pilot is run through the extension.

## Capabilities

### New Capabilities
- `events-across-campuses`: the family of campuses, the week's events across it, filters, who would go, and adding calendars.
- `event-reading`: the server-side model pass, what shows without review, and places read from logged-in CampusGroups pages.
- `go-with-people`: Go with on an event, from the panel, the card and the campus page, using the threshold engine with a private minimum.
- `weekly-picks`: the fixed score, the one line of why, Not for me, and free/busy checked on the laptop.
- `extension-panel`: the side panel, standing rules read by Chrome's built-in model, members-only events kept on the laptop, and what the extension may send.

### Modified Capabilities
<!-- conditional-intents and loopd-browser-extension are not archived yet; this change builds on both. -->
- `campus-listings`: "Source label without a link out" becomes "Source label with a link out". A feed event links to its own page at the source, so people can register there. This follows the founder's 2026-11-24 wish.

## Impact

- **Migration (the founder runs it):**
  - `campus.family` and a Weill Cornell row;
  - `campus_listing_reading`;
  - `campus_listing.place_seen` (place id, seen_at, by);
  - `campus_intent.from_listing`;
  - `campus_pick_hidden`;
  - `campus_rule_match` (person, listing, at, tapped_at).

  It is additive and safe to run twice. It needs the `loopd-browser-extension` migration (`campus_ext_token`, `source_url`) to have been run.
- **Server code:**
  - `lib/campus/import.ts`;
  - new `lib/campus/event-reader.ts`, `lib/campus/family.ts` and `lib/campus/picks.ts`;
  - `lib/campus/intents.ts` (`goWith`);
  - `lib/campus/ext.ts`;
  - new routes `/api/ext/week`, `/api/ext/go`, `/api/ext/place`, `/api/ext/rule-match`;
  - admin Events;
  - the campus page's feed events.
- **Extension:**
  - `manifest.json`: `sidePanel`, `identity`, and the Google Calendar host;
  - a new `panel.html`/`panel.js`;
  - `card.js` (Go with);
  - `content.js`, which reads the room on CampusGroups pages;
  - a new `rules.js` using Chrome's Prompt API;
  - `worker.js`.
- **Cost:**
  - The server reader costs well under $1 a week. The founder approves it before the switch goes on.
  - The built-in model is free.
  - Google Calendar access needs the extension's own OAuth client. It is used by test users until Google verifies it.
- **Existing behaviour that changes:** "I'm in" on feed events, in the card and on the campus page, becomes Go with (design D6).
