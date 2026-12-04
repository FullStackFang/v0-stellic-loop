## 0. Before this change

- [x] 0.1 Build `plan-event-log`, so every event plan is logged from day one
- [ ] 0.2 (Founder) Run the `loopd-browser-extension` migration; then the real-Chrome walk of the card (its tasks 5.2, 5.3)

## 1. Data and feeds

- [x] 1.1 Write `supabase/migrations/<date>_events_across_cornell.sql`, with the rollback line in its header:
  - `campus.family`;
  - the `weill-cornell` row (domains to confirm);
  - family `cornell` on the three Cornell rows;
  - `campus_listing_reading`;
  - `campus_listing.place_seen` (place id, seen_at, by);
  - `campus_intent.from_listing uuid unique`;
  - `campus_pick_hidden`;
  - `campus_rule_match (person_id, listing_id, at, tapped_at)`;
  - row level security on, grants revoked, additive and safe to run twice.
- [x] 1.2 Add the new tables and columns to the test database setup
- [ ] 1.3 A list of calendars for the founder to add, with review on: each school's CampusGroups calendar, the events.cornell.edu calendars (Ithaca, NYC, Weill) and club Luma calendars. (Founder step)
- [x] 1.4 `lib/campus/family.ts`: the campuses in a person's family; does nothing until the column exists

## 2. Reading events (server)

- [x] 2.1 `lib/campus/event-reader.ts`, behind `EVENT_READER_MODEL=on`:
  - the fixed check (members, officers, board → not open);
  - the prompt and JSON shape;
  - places limited to the campus's list, and tags through the word list;
  - a 6 s timeout;
  - a `ModelCall` passed in, so tests never pay.
- [x] 2.2 Call it from `import.ts` for new events and for events whose text hash changed; store the reading
- [x] 2.3 Show without review per D4, keeping the order of trust for places
- [x] 2.4 `POST /api/ext/place`: match the text to a place, store the first match, keep unmatched text as "seen" (D11)
- [x] 2.5 Admin › Events: the guesses and seen text as pills, with reasons and confidence; Fix, Hide, Show, Clear seen

## 3. Go with people (server and web)

- [x] 3.1 `intents.ts`: `goWith(listingId, minPeople)` per D5, moving people out of older outings (D6)
- [x] 3.2 Leave event wants out of the Wants list; `askAgain` skips them; the daily cron closes them when their event ends
- [x] 3.3 Split event wants from typed wants on the trial counts page
- [x] 3.4 Campus page: feed events show Go with with the stepper, and the link out (D10)
- [ ] 3.5 `POST /api/ext/go` (Go with, Can't) with the token; the card's feed-event button calls it

## 4. Picks (server)

- [x] 4.1 `lib/campus/picks.ts`: the score (D7), the fallback for new members, the one line of why, up to 10 candidates
- [x] 4.2 `GET /api/ext/week`: the family's week with filters' data, counts, faces, one known name, the candidates, and the family's tag list
- [x] 4.3 `POST /api/ext/hide` (Not for me) and `POST /api/ext/rule-match`

## 5. The extension

- [x] 5.1 `manifest.json`: `sidePanel`, `identity`, a `key` for a stable id, and the Google Calendar host; the toolbar icon opens the panel
- [x] 5.2 `panel.html`/`panel.js`: the week, filters, picks, Go with stepper, link out, signed-out line; in the campus look
- [x] 5.3 `card.js`: Go with on feed events, with the stepper
- [x] 5.4 `content.js` on CampusGroups: the room selector table; send the room for open events; keep members-only events locally (D13)
- [x] 5.5 `rules.js`: Prompt API with a JSON schema, the pill form fallback, storage, matching, "Matches your rule", rule-match reports
- [x] 5.6 Free/busy: Connect calendar, `getAuthToken` for `calendar.freebusy`, drop busy picks, never send (D8). (Founder: create the OAuth client and add the test users)
- [x] 5.7 "Only you see these": the list, Open on CampusGroups, Add to calendar (.ics made in the extension)
- [x] 5.8 Update `extension/STORE.md` and `/ext/connect` with D14's line; unlisted listing text

## 6. Tests

- [x] 6.1 `lib/__tests__/campus-event-reader.test.ts`: each event-reading scenario, with a fake model
- [x] 6.2 `lib/__tests__/campus-go-with.test.ts`: each go-with-people scenario
- [x] 6.3 `lib/__tests__/campus-picks.test.ts`: the server-side weekly-picks scenarios
- [x] 6.4 `extension/extension.test.ts`: the rule parser fallback, rule matching, free/busy filtering, the room selector, and members-only kept local
- [x] 6.5 Route tests for `/api/ext/week`, `go`, `place`, `hide` and `rule-match`
- [x] 6.6 Run only these and the existing extension, want and import tests with --maxWorkers=3; `tsc --noEmit`

## 7. Hand-over

- [ ] 7.1 Real-Chrome walk: panel, card on CampusGroups and Luma, a rule, the calendar check, a members-only page; network panel shows only D14's sends
- [x] 7.2 Commit on local main, only these files; paste the migration SQL in the reply
- [ ] 7.3 Founder steps:
  - run the migration;
  - approve the reader's cost, then set `EVENT_READER_MODEL=on`;
  - create the Google OAuth client;
  - publish the unlisted store item;
  - send the install link to the pilot club leads.
