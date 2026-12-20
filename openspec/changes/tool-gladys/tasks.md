## 1. Mockup (stop for the founder's yes)

- [x] 1.1 `public/demo/mockups-tool-gladys.html`: Get a vote flow, the vote in Open now, the reminder email; Collect signatures flow, the member's "I've signed", the organizer's confirm list. Phone and laptop.
- [x] 1.2 Founder approves (2026-12-19, the hub version: public/demo/mockups-tool-gladys-hub.html).

## 1b. Prove BoldSign in the sandbox (before any BoldSign code in the app)

- [ ] 1b.1 Founder creates a BoldSign account, a sandbox API key, and sends one sandbox document to two or three of his own addresses.
- [ ] 1b.2 `scripts/boldsign-proof.ts` against the sandbox: list documents, read signer statuses, send a reminder to chosen signers, receive and verify a Signed notification. Write what it found into design.md's open questions.

## 2. Data

- [ ] 2.1 Additive migration (20261228100000_tool_gladys.sql has chase, chosen voters, the chase day, confirm columns, sign tool and the waitlist; the BoldSign connection and followed document wait for 1b): `chase` on asks, `confirmed_at`/`confirmed_by` on answers, `emba_team_ask_chase` unique per ask, person, day; the BoldSign connection, the followed document and its unmatched signers, seen notification ids. Paste the SQL.

## 3. Vote

- [x] 3.1 Test then write the chase schedule (open, halfway, 24h before; once a day; names nobody; stop pill).
- [x] 3.2 Get a vote JOBS entry on the guided flow.
- [x] 3.3 Met when everyone voted; chasing stops; ask events logged.

## 4. Signatures

- [ ] 4.1 Test then write claimed → confirmed → undo and the two bottleneck lines (another tool).
- [ ] 4.2 Collect signatures JOBS entry, signing tool first; https-only link; no fetch.
- [ ] 4.3 Organizer confirm list on the ask page (another tool).
- [ ] 4.4 Connect and disconnect BoldSign for a group; credentials server-side only.
- [ ] 4.4b Connections on the group's Tools page: each signing tool's state; Connect from there and from Collect signatures, returning to where she was; cancel keeps nothing.
- [ ] 4.5 Test then write: pick a document, signers matched by email, unmatched signers counted and never reached.
- [ ] 4.6 Test then write the notification handler: signature verified, applied once, a read on open repairs a miss.
- [ ] 4.7 Chasing a BoldSign document re-sends BoldSign's email, once a day at most.
- [ ] 4.9 Coming-soon tools on the signing-tool step: not selectable; a waitlist each, joined and left with one press, with the count of groups waiting.
- [ ] 4.10 Loopd Sign, test then write: upload one PDF to private storage (10 MB at most); only the organizer and chosen members can read it.
- [ ] 4.11 Loopd Sign, test then write: sign by typed name; refused when not chosen or empty; the row keeps person, name, time and the document's fingerprint; signed at once, nobody confirms.
- [ ] 4.12 Loopd Sign: the signed copy with the signers page (`pdf-lib`), for the organizer and each signer once everyone has signed.
- [ ] 4.8 Signed and Not yet lists on the ask page; the member's card with no "I've signed".

## 5. Demo and check

- [ ] 5.1 Seed "Ezra Ventures (demo)" with invented people, key tool Collect signatures, one open vote, one signature ask.
- [ ] 5.2 Affected tests, `tsc --noEmit`, walk it on localhost, commit only these files on main.
