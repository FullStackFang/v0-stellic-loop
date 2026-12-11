## 1. Mockup first

- [ ] 1.1 `public/demo/mockups-deal-class.html` (untracked): the Maybe sheet with the class (plain order on a shared link; personal order on a personal link), the send step with first name and optional email, Bring someone with the class under the Maybe people, the personal-link email, and the admin tie map with the mark for ties from picks. Phone and laptop. Founder's yes before any code.

## 2. Data

- [ ] 2.1 Migration: `deal_personal_link (slug, contact_id, sent_at)`; `tie_evidence_v` with the branches `pick`, `picked_back`, `accepted`, `came_with` (design D8); `tie_level_v` with `kinds` and `event_keys` columns. Additive, re-runnable, rollback in the header. Paste the SQL in the reply.
- [ ] 2.2 `lib/deal/pledge.ts`: `cohort` on a deal; Granny Annie's gets `emba-nyc-2027`.

## 3. The deck

- [ ] 3.1 `lib/campus/pact.ts`: the deck of parties and `c:` classmates (design D2), the plain order (D3), the personal order from `tie_level_v` and `group_contact` (D4). Tests: one card per person, never an address, the plain order is the same for two visitors, the personal order follows seeded ties.
- [ ] 3.2 Picks of `c:` handles create the recipient party from the contact; `emailsOf` resolves both handle kinds. Test: a classmate picked gets one invitation at the directory address.
- [ ] 3.3 Parties without an address (D5): Maybe with a first name only; the signed party cookie, the old email cookie still read. Tests.

## 4. No check, and naming

- [ ] 4.1 Picks on a deal queue at once; no prove email for deals (D6). Update the im-in-if tests that expected the check.
- [ ] 4.2 Naming needs proven and close. Test: close but unproven is "Someone"; the "Looking everywhere" test still holds.
- [ ] 4.3 Abuse limit (D7): three parties with picks per deal per day per keyed client address. Test.

## 5. Personal links

- [ ] 5.1 The `deal-you:` token; opening it sets the cookie, proves the party, drops `you` from the address bar.
- [ ] 5.2 The personal-link email (invitation look, one button "Your link"), kind `personal`, once per contact per deal, opt-out respected, behind `PACT_MAIL_SENDING`.
- [ ] 5.3 Admin: "Email the class their links" on the deal's row, with the count sent. Test that a second press sends nothing new.

## 6. The page

- [ ] 6.0 Your people first (design D10): the people query (strongest untouched ties, at most three); the prompt on the page for identified people (Ask / Not now) after I'm in and at the head of Maybe; the one email for people known by a typed address, with their personal link; logging `prompt_shown`, `prompt_ask`, `prompt_not_now`. Tests: Nat and Lydia both ways; a typed address sees nothing on screen; one email per deal; an opted-out friend is never suggested.

- [ ] 6.1 `app/deal/[slug]/pact.tsx` and `page.tsx`: the longer deck, the send step with first name and optional email, Bring someone with the class, as the mockup.
- [ ] 6.2 Logging (D9): `shown` when the sheet opens, skip, pick, unpick and Done with positions. Test the order of the log for a skip then a pick.

## 7. Ties

- [ ] 7.1 Tests for the evidence: a proven pick, an unproven pick without a yes (absent), with a yes (present), a pick back, came together; the organizer's mark unchanged.
- [ ] 7.2 `lib/people/tie-map.ts` and the tie map: the tags for ties from picks and "new", as the mockup.

## 8. Words and ship

- [ ] 8.1 `app/privacy/page.tsx`: the deal paragraph (the class offered by first name, no check, who is named, personal links).
- [ ] 8.2 `tsc --noEmit`, lint, the affected tests; one production build at the end if no dev server runs; commit on local main.
- [ ] 8.3 Founder: run the migration; seed the tie map; press "Email the class their links"; walk it with two phones.
