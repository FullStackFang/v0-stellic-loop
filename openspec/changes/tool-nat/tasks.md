## 0. Before anything (blocking)

- [ ] 0.1 Confirm with Nat what the monthly campaign contains and what their code automated; update proposal, design D2 and the spec.

## 1. Mockup (stop for the founder's yes)

- [ ] 1.1 `public/demo/mockups-tool-nat.html`: the job's screens with last month's counts, the editable draft, the send screen, the email a member gets.
- [ ] 1.2 Founder approves.

## 2. Build

- [ ] 2.1 Additive table for sent campaigns (group, month, featured events, sent at). Paste the SQL.
- [ ] 2.2 Test then write the facts builder (no names, privacy floor on wants).
- [ ] 2.3 Draft writer on the existing gateway pattern, lengths capped and cleaned; tests with a stub writer.
- [ ] 2.4 Send: headcount per featured event, answer links per member, pasted addresses used once and not stored, unsubscribe line.
- [ ] 2.5 Copy and Share to WhatsApp pills for posts.
- [ ] 2.6 Last month's counts from the log.

## 3. Check

- [ ] 3.1 Affected tests, `tsc --noEmit`, walk it on localhost with sending printed to the console, commit only these files on main.
