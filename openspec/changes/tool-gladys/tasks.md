## 1. Mockup (stop for the founder's yes)

- [ ] 1.1 `public/demo/mockups-tool-gladys.html`: Get a vote flow, the vote in Open now, the reminder email; Collect signatures flow, the member's "I've signed", the organizer's confirm list. Phone and laptop.
- [ ] 1.2 Founder approves.

## 2. Data

- [ ] 2.1 Additive migration: `chase` on asks, `confirmed_at`/`confirmed_by` on answers, `emba_team_ask_chase` unique per ask, person, day. Paste the SQL.

## 3. Vote

- [ ] 3.1 Test then write the chase schedule (open, halfway, 24h before; once a day; names nobody; stop pill).
- [ ] 3.2 Get a vote JOBS entry on the guided flow.
- [ ] 3.3 Met when everyone voted; chasing stops; ask events logged.

## 4. Signatures

- [ ] 4.1 Test then write claimed → confirmed → undo and the two bottleneck lines.
- [ ] 4.2 Collect signatures JOBS entry; https-only link; no fetch.
- [ ] 4.3 Organizer confirm list on the ask page.

## 5. Demo and check

- [ ] 5.1 Seed "Ezra Ventures (demo)" with invented people, key tool Collect signatures, one open vote, one signature ask.
- [ ] 5.2 Affected tests, `tsc --noEmit`, walk it on localhost, commit only these files on main.
