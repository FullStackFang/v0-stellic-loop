## 0. Before building

- [x] 0.1 On the founder's Luma Holiday Party page, check what the guest list carries: a stable profile id per guest (link to luma.com/user/…), whether every guest sees it or only hosts, and the home page's upcoming list markup. Record the selectors and the answer to the design's first open question in design.md.
- [ ] 0.2 Founder asks Cornell for an OK on reading signed-in Luma pages (as for CampusGroups). Until then the readers run only for the founder's account (server flag).

## 1. Data

- [x] 1.1 Migration `<date>_cross_service.sql`: `campus_event_link`, `campus_attendance`, `campus_attendance_change`, `campus_tie`, `campus_guest_code` (event ↔ code), `campus_guest_refused`, `campus_code_claim`, `campus_group_suggestion` (+ members, accepts), `campus_consent`; allow `origin='service'` on `campus_listing`. Additive, safe to run twice; readiness through `there()`.
- [x] 1.2 `LOOPD_GUEST_KEY` read server-side only; routes answer `off` when it is unset. Test that no table or log holds a received hash.

## 2. Readers (extension)

- [ ] 2.1 `extension/readers/luma.js`: `isMine`, `read(document)` for an event page and the home page, selectors in one table, failing closed. Fixture pages in `extension/extension.test.ts` (going, waitlist, hosting, not registered, hidden guest list, layout changed). *(Event page built and tested; the home page waits for its signed-in markup, read on the founder’s Chrome.)*
- [x] 2.2 `content.js` runs the reader on Luma pages after the consent is given; hashes guest and own profile ids with SHA-256 on the laptop; keeps names on the laptop for the panel.
- [x] 2.3 `worker.js`: `attendance`, `guests` and `self` added to the send whitelist, checked field by field with the caps in design D4. Tests that names, photos and links never pass.

## 3. Own attendance (server)

- [x] 3.1 `/api/ext/attendance`: records status and changes; one event, many links (link, then campus + start ± 15 min + title similarity + place); new `origin='service'` listing otherwise. Tests for the spec scenarios (signed up, cancelled, same party twice, different events same time).
- [ ] 3.2 Who sees a service event (design D6) in the week, the card and the assistant tools; links only to people going and people who know them. Tests for the invitation-only dinner. *(Week and campus list done; the assistant tools not yet.)*
- [x] 3.3 "Hide from Loopd": route, extension stops sending it, event gone when no member is left.
- [ ] 3.4 Admin › Events: service events show their links; split a wrong merge; merges logged.

## 4. Ties

- [x] 4.1 `/api/ext/guests` and `/api/ext/self`: key hashes into codes, drop refused codes, link codes to the event; a code joins its person once, second claim refused and logged.
- [x] 4.2 Tie weights (design D8), rebuilt nightly in the daily cron and updated on each `guests` send. Tests: dinner outweighs party, recent outweighs old, checked in counts double.
- [x] 4.3 `knownTo` adds members above the tie bar ("Went to things with you"); `timesOut` adds events both checked in at (going-together delta). Tests that a code is never shown.

## 5. Panel and card

- [x] 5.1 `/api/ext/week`: "You're going" (own attendance going/hosting, outings, Go with reached), and the week list including `member` and `service` listings the person may see.
- [x] 5.2 `panel.js`: "You're going" card above Picked for you, rows with known faces and, from the laptop, "+ N on Luma"; "Hide from Loopd" on each own row. Mockup first at `public/demo/mockups-ext-going.html`; build after the founder's yes. *(Founder picked A, 2026-12-05, with no "Did you go?" (A′ in the mockup).)*
- [ ] 5.3 The event-page card on Luma shows people you know going (server) and the count of other guests (laptop).
- [x] 5.4 "Did you go?" on the panel the day after an event the person was going to; writes the same check-in as an outing. *(Server and route done (`/api/ext/went`, `ask` on each row); asked as "Go again with …?" instead, see D7. Keeping the go-again answer itself, and reading Luma's own door check-in, are still open.)*

## 6. Suggested groups

- [x] 6.1 Nightly finder (design D10): 3–12 members, every pair ≥ 3 shared events in 120 days, ≤ 3 suggestions a person, named from the common host, anchored to an existing group when the host matches.
- [ ] 6.2 Shown only to its members, each seeing only members they know; accept/dismiss; a group made when 2 accept, nobody added without accepting. Mockup first, with the founder's yes before building.

## 7. Consent, removal, deletion

- [x] 7.1 Consent card on `/ext/connect` (design D12), recorded with its words' version; readers stop on a new version until agreed.
- [x] 7.2 `/remove-me` page: profile link → code → ties deleted, code refused; same answer either way. Tests.
- [x] 7.3 `lib/emba/privacy.ts` deletion and export include attendance, joined codes and ties. Tests.
- [x] 7.4 `extension/STORE.md`, `/ext/connect` "what it sends" line and `/privacy` updated; store privacy answers rewritten for the new data.

## 8. Ship

- [ ] 8.1 Extension 0.5.0 from the folder for the founder's account; walk the Holiday Party page end to end (home page → You're going → guests → known faces).
- [ ] 8.2 Founder runs the migration and sets `LOOPD_GUEST_KEY`; turn on for students after Cornell's OK; then the store package.
