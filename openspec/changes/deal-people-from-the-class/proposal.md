## Why

On a deal page, Maybe and Bring someone offer only the people who already answered on that page, in the order they came, and Maybe asks for an email and a check email before any pick counts. For the Granny Annie's demo this is both too little and too much: the people worth suggesting are the whole class, which Loopd already holds (the class directory, its groups and the tie map the founder is seeding), and the check email is friction on a phone at a bar. Every pick is also the best evidence of who goes out with whom that Loopd could collect, and today it is not fed back into the ties.

## What Changes

- Maybe and Bring someone on a deal offer the deal's class (the contacts of its cohort in the people graph), not only people already on the page. Someone not on the page yet who is picked gets the usual one invitation, at the address in the class directory.
- **Static to start:** anyone arriving through a shared or plain link sees one order: people in, then people who said Maybe, then the class A to Z. Nothing in that order depends on who is looking.
- **Your people first:** when someone says I'm in or Maybe, they are prompted to bring their strongest ties who have not answered ("Lydia isn't in yet", Ask / Not now), on the page when identified, else by one email to their own address. Both ways: Nat is prompted for Lydia, and Lydia for Nat.
- **Personal links:** the organizer can email each classmate their own link to the deal. Opening it identifies the classmate (the link went to their directory address), so their list is ordered by the tie graph: their closest people first, then people in their groups, then the plain order. No reason or score is shown.
- **No check email, no sign-in.** Maybe asks for a first name; the Cornell email is optional ("Tell me when it's on"). The phone remembers the person. **BREAKING** (spec): the requirement that a deal sender proves their address before invitations are queued is removed.
- A sender whose address is not proven (no personal link, no account) is never named in an invitation; they are counted ("Someone"). Close-tie naming stays for proven senders.
- **Picks feed the ties.** A pick, two people picking each other, a yes, and coming together become evidence in the tie graph, as their own kind, beside the organizer's marks and members' answers. An unproven sender's pick counts only once the picked person says yes. The admin tie map shows these ties with their own mark.
- **Everything is logged:** which list each person was shown and in what order, skips, picks, unpicks, sends, answers, matches and who came.
- I'm in is unchanged: first name and Cornell email, for the count and the door.

## Capabilities

### New Capabilities
- `deal-class-deck`: who a deal page offers in Maybe and Bring someone (the class), the plain order, personal links and the personal order, and what is logged about what was shown.
- `tie-evidence-from-picks`: how picks, mutual picks, yeses and coming together become tie evidence, the rule for unproven senders, and how the tie map shows it.

### Modified Capabilities
- `im-in-if`: Maybe on a deal asks a first name with the email optional; who can be added on a deal widens to the class; the "proves their address first" requirement is removed; unproven senders are never named; the deal's own invitations may go to a directory address.

## Impact

- Code: `lib/campus/pact.ts` (deck, parties without an address, picks of contacts), `app/deal/[slug]/` (sheet, actions, page props, personal-link cookie), `lib/campus/pact-send.ts` (naming rule, the personal-link email), `lib/people/` (deck order from `tie_level_v`, tie map marks), `app/c/admin/` (Email the class their links), `lib/deal/pledge.ts` (a deal's cohort).
- Database: one additive migration: `tie_evidence_v` gains the pick branches; a table for personal links sent. Uses the existing `contact`, `group_contact`, `contact_tie_mark`, `campus_pact_*` tables.
- Email: a new one-off kind (the personal link), behind `PACT_MAIL_SENDING`, sent only when the organizer presses for it.
- Privacy page: the deal paragraph changes (class offered by first name; no check; who is named).
- Look: the sheet's list grows from a handful to the class; a mockup before building.
