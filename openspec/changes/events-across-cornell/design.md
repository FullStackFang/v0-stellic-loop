## Context

What exists:
- **Hourly feed read.** `lib/campus/import.ts` reads each feed that is on, every hour (`/api/cron/campus-feeds`), into `campus_listing`. Public CampusGroups feeds replace every place with "Sign in to download the location". Since b4b8b46, new events from a feed marked `review` wait hidden until the founder pins a place in admin › Events.
- **Tags and interests.** Events carry tags (`campus_listing_tag`). People keep interest phrases (`campus_interest`).
- **The threshold engine** (`conditional-intents`) is built: wants, members' private terms, plans on a want (`campus_intent_plan`, one per listing), `settle`, emails, check-in, and "same time next week".
- **The want reader.** A small model reads a want's line through the AI Gateway, behind `INTENT_READER_MODEL=on`, with fixed rules as the fallback (`lib/campus/intent-reader.ts`).
- **The extension** (`loopd-browser-extension`, commit 5eaf450) is built and not yet live. Its migration is not run, and the real-Chrome walk and the store listing are still open.
  - It shows an MV3 card on Luma, Posh, Eventbrite and CampusGroups event pages, keyed by the page address.
  - It has its own revocable token (`campus_ext_token`) and talks to Loopd through the service worker.
  - Its design says it reads nothing on the page beyond the address. D11 here changes that for CampusGroups rooms only.
- **Campuses are separate rows** (`cornell`, `cornell-tech`). A person may use a campus whose email domain matches theirs (`mayUse`).

**Founder decisions (2026-12-04):**
- The browser comes first.
- Standing rules suggest, and one tap commits.
- Chrome's built-in model is the model on the laptop.
- Cornell approved reading CampusGroups pages while the student is logged in.

## Goals / Non-Goals

**Goals:**
- One list of the week's events across Cornell Ithaca, Cornell Tech and Weill Cornell, in a Chrome side panel.
- The founder reviews only the events the model is unsure about. Rooms seen by logged-in students fill in places for everyone.
- Go with uses the threshold engine unchanged, from the panel, the card and the campus page.
- Three picks a week that can be explained and tested, with the student's calendar never leaving the laptop.
- Standing rules that find matches, without committing anyone.

**Non-Goals:**
- Reading email (Pulse) or contacts.
- Automatic commits. A press is still required (conditional-intents D12). Rule matches are only logged.
- A downloaded model (Qwen via WebGPU).
- A new events page in the web app.
- Firefox, Safari or phone browsers.
- A learned ranking.

## Decisions

**D1. A campus family.**
- Add `campus.family text`, set to `cornell` on Cornell, Cornell Tech and a new `weill-cornell` row (domains `{med.cornell.edu}`, to confirm).
- A person who may use any campus in a family sees the whole family's events and can press Go with on any of them.
- Each event keeps its own campus, which is its school pill.

*Alternative:* one merged Cornell campus. Rejected, because the campuses have their own maps, places and front pages.

**D2. Feeds are rows added in admin.** No new reading code is needed. Every new CampusGroups feed is added with `review` on. The founder adds feeds from a list I prepare.

**D3. The server reader runs after the hourly read, once for each new or changed event.**
- `lib/campus/event-reader.ts` asks the same small gateway model the want reader uses, for a JSON answer with a 6-second timeout.
- The answer:
  - `kind`, from a closed list: social, sport, talk, career, arts, food, meeting, other;
  - `tags`: up to 3, resolved to campus tags through the existing word list;
  - `open`: whether anyone may come;
  - `place`: a name from the campus's own places, or null;
  - a confidence from 0 to 1 for `open` and for `place`;
  - one short reason for each.
- It is stored in `campus_listing_reading`, with a hash of the text it read, so changed text is read again.
- A fixed check runs before the model: titles with members, officers or board are marked not open, and the model isn't asked.

**D4. Which events show without the founder.**
- An event shows with its place when its reading has `open` yes and a place from the campus list, both at or above `EVENT_SHOW_AT` (default 0.85).
- So does an event that has a place seen on a CampusGroups page (D11).
- Otherwise it waits as today, with the guesses as pills in admin › Events.
- Events read as not open stay hidden until the founder shows them.
- With the switch off, or when the model fails, events wait as they do now.
- Order of trust for a place, highest first: set by hand > seen on a logged-in page > the model's guess.

**D5. Go with is a want with one plan, on the event's own listing.**
- Add `campus_intent.from_listing uuid unique`.
- The first press makes the want and its plan:
  - the want takes the event's title and tags, and its arm is drawn at random;
  - `created_by` is null, so it counts against nobody's limit of wants;
  - the plan is `campus_intent_plan` on the existing listing, with a new outing.
- Later presses join with the person's own minimum (2 when unset) and answer "I can", in one transaction.
- Settle, going, emails, check-in and the step log are unchanged.
- Event wants are left out of the Wants list, `askAgain` skips them, and each closes when its event ends.

**D6. Old "I'm in" on feed events.**
- The card (`card.js`, `/api/ext/in`) and the campus page show Go with on feed events.
- Someone already in an older outing on that listing is moved into the plan's outing.
- Plans people post keep "I'm in".
- An event the card adds from an unknown page still becomes a posted plan, as in `loopd-browser-extension` D6.

**D7. Picks: a fixed score on the server.** `GET /api/ext/week` returns the week across the family and up to 10 ranked candidates. The candidates are events the person can see, hasn't pressed and hasn't hidden.

```
score = 3 × (event tags among the person's kept interests)
      + 2 × (event tags among tags of things they checked in to in the last 90 days)
      + 2 × min(2, people they have gone out with who pressed Go with)
      + 1 × (event shares a tag with a want they're in)
```

- Ties go to more people in, then to the earlier start.
- When every score is 0, the candidates are the events at their own school with the most people in.
- Each candidate carries one line of why: the largest part of the score, in words.
- No score is sent or shown.

**D8. Free/busy on the laptop.**
- The extension asks Google for `calendar.freebusy` only, with `chrome.identity.getAuthToken`, after the student presses Connect calendar in the panel.
- It calls Google's freeBusy endpoint from the extension, drops busy candidates and shows the top three.
- Neither the token nor the answer is sent to Loopd.
- Requirements:
  - an OAuth client of type Chrome extension;
  - a stable extension id, via a `key` in the manifest, so unpacked copies match the client;
  - test users until Google verifies the app.
- On any failure, the picks are shown without the calendar check.

**D9. The side panel** (`chrome.sidePanel`, opened from the toolbar icon). From top to bottom:
1. **This week across Cornell:** school, day and tag pills, then a list of rows with the time, title, school, place (marked "best guess" when guessed), the count, up to three faces, one known name, and Go with.
2. **Picked for you:** three picks, each with a line of why, Not for me and Go with.
3. **Your rules:** each rule as pills, with Edit and Delete, plus a box to type a new one.
4. **Only you see these:** members-only events seen on CampusGroups (D13).

Go with opens an inline stepper ("I'd go if at least N") with Count me in. Each event has an "Open on CampusGroups/Luma" pill that opens its page in the tab. Everything is in the campus look, with every clickable control a pill.

The card on event pages keeps its four states. Its main button becomes Go with on feed events, with the same stepper.

**D10. Link out.** Feed events link to the item's own page (`source_url`), in the panel, the card's app view and the campus page. This reverses "Source label without a link out" (founder's wish, 2026-11-24).

**D11. Rooms read from logged-in CampusGroups pages.**
- On a CampusGroups event page, the content script reads the location the page shows to a logged-in student, from one small selector table kept beside the D2 path table.
- If the event matches a Loopd listing that is open to everyone, the worker sends `{listing, place text}` to `POST /api/ext/place`.
- The server matches the text to the campus's places, using the same matcher the reader uses. A match is stored as `place_seen`, the first match wins, and later reports are ignored unless the founder clears it.
- Text that matches no place is kept in admin › Events as "seen: <text>" for the founder to pin.
- Nothing else from the page is read.
- This changes `loopd-browser-extension` D1, which said the extension reads nothing but the address. That change is limited to CampusGroups rooms.

**D12. Standing rules with Chrome's built-in model.**
- The student types a rule. The panel calls the Prompt API (`LanguageModel`) with a JSON schema and gets back:
  - `tags[]`, from the family's tag list sent with the week;
  - `days[]`;
  - a time window;
  - `min_people`;
  - `only_if_free`.
- The rule is shown as pills, and the student fixes any of them before Save.
- Rules are kept in `chrome.storage.local` and never sent.
- When the model is unavailable on that laptop, a form with the same pills takes its place.
- Matching is plain code: each week's events are checked against each rule, and free/busy is checked when the rule asks for it.
- Matches go above the picks, marked "Matches your rule", with Go with already set to the rule's minimum. One press commits.
- For each match the worker sends `{listing}` to `/api/ext/rule-match`, and `{listing, tapped}` when the student presses. No rule text is sent.

**D13. Members-only events stay on the laptop.**
- A CampusGroups event page whose event Loopd doesn't list as open is kept in `chrome.storage.local`: title, time, room and address, read from the page.
- It shows under "Only you see these" with Open on CampusGroups and Add to calendar (an .ics made in the extension).
- It has no Go with in Pilot 1, so nothing about it reaches Loopd.

**D14. What the extension may send** (stated in the store listing and on `/ext/connect`):
- the page address of event pages;
- a room for an event that is open to everyone;
- Go with, Can't and Not for me;
- rule-match ids.

Never sent: calendar data, rule text, members-only events, or anything from other sites or other pages.

## Risks / Trade-offs

- **The model guesses a place wrongly.** It shows on its own only when the place is on the campus list and above the bar, and it is marked "best guess". Rooms seen on logged-in pages correct it.
- **A student reports a wrong room.** The first match wins and the founder can clear it. Only text that matches a place on the campus list is used.
- **CampusGroups changes its page layout.** Only the selector table changes. Until it's fixed, the model's guess or the founder's review fills in places.
- **The built-in model isn't on every laptop.** Picks don't need it, and rules fall back to the pill form.
- **Google's verification of the calendar access.** The pilot runs with up to 100 test users. Picks work without the calendar.
- **Students worry about being watched.** The extension sends only what D14 lists, and the panel shows a line saying so, with Disconnect.
- **Event wants crowd the trial counts.** The counts page splits event wants from typed wants.
- **Cost.** About 150 events a week at the small model's price, well under $1 a week. The founder approves it before the switch goes on.

## Migration Plan

1. The founder runs the `loopd-browser-extension` migration, if it hasn't been run yet.
2. The founder runs `supabase/migrations/<date>_events_across_cornell.sql`: the family, the Weill row, `campus_listing_reading`, `campus_listing.place_seen`, `campus_intent.from_listing`, `campus_pick_hidden` and `campus_rule_match`. It is additive and safe to run twice.
3. Code ships with `EVENT_READER_MODEL` off. Routes and pages check for the new tables first.
4. Feeds are added. The founder turns the reader on and watches admin › Events for a week.
5. The extension goes out as an unlisted Chrome Web Store item for the pilot clubs. Until then, it is loaded from the folder.
6. Rollback: switch the reader off, `update campus set family=null`, and pull the store item. The new tables can stay.

## Open Questions

- Which email domain or domains Weill Cornell students sign in with.
- Whether Johnson and the other Ithaca schools have their own CampusGroups calendars.
- Whether "would go" counts the whole family or only the event's own school. It counts the whole family for now.
