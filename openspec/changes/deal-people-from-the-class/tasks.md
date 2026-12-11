Saturday 2026-12-12, 5:45pm is the night. Groups 1-6 are for Saturday; everything else is "After the night" in the design.

## 1. Mockup first

- [ ] 1.1 `public/demo/mockups-deal-class.html` (untracked), redone to this scope: a classmate on their personal link (Maybe with the class in their order; I'm in → "Lydia isn't in yet", Ask / Not now, with "They'll see it's from you"; Bring someone with the class), the typed-address refusal, the personal-link email (date Saturday December 12), the admin button. The shared-link and tie-map screens move to a "later" section. Phone and laptop. Founder's yes before any code.

## 2. Data

- [ ] 2.1 Migration: `deal_personal_link (slug, contact_id, sent_at, opened_at)`; `campus_pact.kind` (`condition`/`invite`) and `campus_pact.named` (design D6, Migration Plan). Additive, re-runnable, rollback in the header. Paste the SQL in the reply; the founder runs it.
- [ ] 2.2 `lib/deal/pledge.ts`: `cohort` on a deal; Granny Annie's gets `emba-nyc-2027`.
- [ ] 2.3 Read the cohort's contacts: every address passes `schoolEmail`, and every contact has a first name. Report any that do not before the links are sent.

## 3. Personal links

- [ ] 3.1 The `deal-you:` token, the route `/deal/[slug]/you/[token]` (sets the cookie, records `opened_at`, redirects), and `known` reading the personal cookie before the typed one; "Not you?" clears both. Proof on the first press, not the GET. Tests: open then press proves; open alone does not; a bad token is ignored.
- [ ] 3.2 The typed-address refusal on I'm in, Maybe and Can't (design D2). Test: typing a linked classmate's address saves nothing and shows nothing of theirs.
- [ ] 3.3 The personal-link email and the admin button: direct send, once per contact per deal, opt-out respected, behind `PACT_MAIL_SENDING`, `to_regclass` check. Tests: two presses send once; an opted-out address gets nothing.

## 4. The class, the order, the prompt

- [ ] 4.1 The deck for a known classmate: cohort contacts plus parties, once each, never the viewer, last initial on shared first names, `c:` handles creating the recipient party from the directory (design D3). Shared-link visitors: today's deck. Tests.
- [ ] 4.2 The order (D4): own marks and the organizer's marks touching me, strongest first; then in, Maybe, A to Z. Test that another person's own answer about me does not move them.
- [ ] 4.3 Your people first (D5): the query, the prompt after I'm in and at the head of Maybe, Ask / Not now, logging. Tests: Nat and Lydia both ways; Can't, opted out and already picked are left out.

## 5. Naming and timing

- [ ] 5.1 Set `kind` and `named` when a pick is made (D6).
- [ ] 5.2 `gatherInvites`: gather only due picks; named invite picks alone, 10 minutes, outside the daily limit (D7). `compose` and `inviteView` read `named`; the sender's name comes from the directory. Tests: "Named and fast", "A pick not yet due", "Maybe then Go anyway", and "Looking everywhere" still holds.
- [ ] 5.3 Tests the change breaks, updated rather than deleted: `lib/__tests__/campus-pact.test.ts` (the gathering and naming cases), `lib/__tests__/campus-pact-mail.test.ts`, `app/deal/deal-page.test.tsx` (the sheet's people).

## 6. Page, words and ship

- [ ] 6.1 `app/deal/[slug]/pact.tsx` and `page.tsx`: the class deck, the prompt, "They'll see it's from you", "Not you?", as the mockup.
- [ ] 6.2 `app/privacy/page.tsx`: personal links; classmates see the class by first name; who is named and when.
- [ ] 6.3 `tsc --noEmit`, lint, the affected tests; one production build at the end if no dev server runs; commit on local main.
- [ ] 6.4 Founder: run the migration; seed the tie map; publish; press "Email the class their links" before posting the deal in the class chat; walk it with two phones (one on a link, one on the shared link).
