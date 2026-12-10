Phase 1 (groups 1 to 8) is the Granny Annie's page, `/deal/granny-annies`, for Saturday December 12 2026. Phase 2 (groups 9 to 11) is the extension card and comes after.

## 1. Look first (stop for the founder's yes)

- [x] 1.1 Mockup `public/demo/mockups-im-in-if.html`, on a saved copy of the live Granny Annie's page. Round 1 (a form in the card) rejected; round 2 look A picked 2026-12-10: Maybe opens a swipe sheet, a tab per person, the dots, no "how many it takes" (design D0b).
- [ ] 1.2 Add to the mockup what look A does not show yet: a tab pressed (take a person off), "Someone not here yet" (the link), "Say it your way", the pill for how it reads in its three states, the friend's page after yes, a no, no answer, and I'm in and Can't with their one field.
- [ ] 1.3 Founder answers design Open Questions 1, 2, 2b and 2c. The page work (group 7) waits for these; groups 2 to 6 do not.

## 2. Data

- [ ] 2.1 Migration `supabase/migrations/<date>_campus_pact.sql`: the `campus_pact_*` tables of design D3 and D4, keyed by event key, their unique indexes for the limits, row level security on and no grants (as `deal_pledge`), drop statements in the header. Additive, safe to run twice.
- [ ] 2.2 `pactReady(q)`, like `dealReady`.

## 3. Matching (pure, tests first)

- [ ] 3.1 Tests `lib/__tests__/campus-pact-match.test.ts`: a pair; the chain of three confirms only on C's yes; one of two named missing; the first yes of three confirms; nobody in when none has answered; two maybes that name each other confirm; going people are never removed; an unproven sender is not in the set; number and people both needed, in each order.
- [ ] 3.2 `confirmed(parties)` in `lib/campus/pact.ts` (design D5).

## 4. Wording (pure, tests first)

- [ ] 4.1 Tests `lib/__tests__/campus-pact-wording.test.ts`: fixed choices; anonymous never draws `named`; `group` only when a group name is allowed (a deal's school; a shared group of five or more); equal shares over many draws with an injected random; the true ending when the sender has other conditions; arms off gives `named` marked default; a new variant is one entry.
- [ ] 4.2 `lib/campus/pact-wording.ts`; `drawOne` shared with `pickArm` in `intents.ts`, `pickArm`'s tests unchanged and green.

## 5. Library (lib/campus/pact.ts), for deals

- [ ] 5.1 Parties by event key and typed address (`email_key`); `prove`.
- [ ] 5.2 `nameThem`: the limits (three live, no repeat), the commit and the pact rows; the wording draw and the queued invitations only once the sender is proven; someone already pledged gets no invitation.
- [ ] 5.3 `answerInvite` (yes / no), `cantFor`, `goAnyway`, `release`; each writes the log.
- [ ] 5.4 `settlePacts(q, eventKey, now)`: reads parties, calls `confirmed`, pledges the confirmed on a deal, writes the match with each condition and its source, queues "It's on".
- [ ] 5.5 `expirePacts(q, now)`: the deadline, the sender's message, deleting typed addresses (unanswered at expiry; never-proven senders' friends; answered at 30 days after the event).
- [ ] 5.6 Tests `lib/__tests__/campus-pact.test.ts` for 5.1 to 5.5, including: one message per sender, recipient and event; an opted-out address gets nothing; the address is gone after expiry and the invitation row remains; waiting people are not in the deal's count and confirmed ones are.

## 6. Email and links

- [ ] 6.1 Export `signed` / `readSigned` from `intent-mail.ts`; existing link tests stay green.
- [x] 6.2a `lib/campus/pact-mail.ts`: the invitation (a ticket; a nudge; names only for close ties, others counted) and "It's on"; preview from the real templates with `npx tsx scripts/pact-mail-preview.ts` at `/demo/mockups-im-in-if-email.html`; render tests in `campus-pact-mail.test.ts` (design D0c).
- [ ] 6.2b The wait: `send_after` on a queued invitation (two hours, `PACT_MAIL_WAIT_MINUTES`), one email per reader per event for everything due, nothing for a pick taken back, at most one a day; `names` from `contact_tie.strength = 3` by email. Tests for each.
- [ ] 6.2 `lib/campus/pact-mail.ts`: the other three emails in the same frame (prove, declined, expired), `drainPactMail`, the opt-out header and link; `PACT_MAIL_SENDING`.
- [ ] 6.3 `app/api/cron/intent-mail/route.ts`: also run `expirePacts` and `drainPactMail` (it must not return early when wants are not ready).
- [ ] 6.4 `app/api/if-link/[token]`: Send your invitations, Go anyway and Don't send me these, each behind a button.
- [ ] 6.5 Tests `lib/__tests__/campus-pact-mail.test.ts`: queue with sending off, one send per row, no reminder, the "over" cases.

## 7. Pages (after the other session's deal work has landed)

- [ ] 7.1 `lib/deal/pledge.ts`: `school` on `Deal`. `app/deal/[slug]`: the three pills, the Maybe sheet (swipe, tabs, the dots, Done, one field), Can't, the Maybe line and the confirmed state, the research line; `deal-page.test.tsx` extended.
- [ ] 7.2 `inviteView(token)`: the one read for the recipient's side (design D7).
- [ ] 7.3 `app/if/[token]`: the page and its actions (yes, no, name your own people), the research line, the privacy link, the link back to the deal.
- [ ] 7.4 Test `app/if/if-page.test.tsx`: answers with no session; a GET records only "opened".
- [ ] 7.5 The anonymity test (design D7): the sender's one-of-a-kind name is absent from the email, the token, the page and every action's answer, for `friend` and `group`, before and after an unconfirmed yes.
- [ ] 7.5b The Granny Annie's walk as one test (spec "Granny Annie's is the test"): on the slug `granny-annies`, 12 in, Maya adds Priya, Sam and Dev; the count before and after Sam's yes; the "It's on" messages; the walk with only a no, and Go anyway.
- [ ] 7.6 Admin page: an event's committed people with a tick. CSV route: per wording sent, opened, yes, confirmed, attended; random only, fixed in a second block; the note on Go with at the top. Tests for the counts.
- [ ] 7.7 `app/privacy/page.tsx`: one paragraph on named friends, the single message, the opt-out, deletion, and the wording research.

## 8. Ship phase 1

- [ ] 8.1 `tsc --noEmit`, the affected tests only, one production build at the end.
- [ ] 8.2 Commit on local main; paste the migration SQL in the reply.
- [ ] 8.3 Founder: run the migration; walk `/deal/granny-annies` on localhost with two browsers, sending off (the queued rows can be read).
- [ ] 8.4 Founder: Resend key, from address and `NEXT_PUBLIC_APP_URL` in production; `PACT_MAIL_SENDING=on`; a walk with addresses of his own; publish.
- [ ] 8.5 Founder: check the design with Cornell's IRB before `PACT_WORDING_ARMS=on`. Until then Whatever works best sends the named wording.
- [ ] 8.6 Saturday: tick who showed up; pull the CSV.

## 9. Phase 2: the engine on listings

- [ ] 9.1 Parties for people with accounts; `going` from outings; confirmed account holders put in one outing (design D5).
- [ ] 9.2 `min` from Go with N in `settlePacts`; the loop with `resettle`; `resettle` in `intents.ts` leaves out people with a live named condition. Affected intents tests stay green; a test for a person with both, in each order, with each condition's source on the match.
- [ ] 9.3 The group wording from a shared Loopd group of five or more.

## 10. Phase 2: the extension

- [ ] 10.1 Mockup of the card (three buttons, the list of known people with a typed row, the off states), then the founder's yes.
- [ ] 10.2 `lib/campus/ext.ts`: `pact` on the card's answer, with the off reasons of design D2 (members-only; not yet in Loopd).
- [ ] 10.3 `/api/ext/if` route and handler: list, save, can't; tests in `app/api/ext/ext-routes.test.ts`.
- [ ] 10.4 `worker.js`: kinds `if-list`, `if-save`, `cant`, strictly shaped.
- [ ] 10.5 `card.js` and `content.js`: three buttons, the list, the reading choices, the confirmation, the off states, the research line; the Go with stepper removed, its number shown as a line.
- [ ] 10.6 `extension/extension.test.ts`: the three buttons; nothing sent until save; nothing sent on a members-only page; a fourth name refused.

## 11. Phase 2: words and ship

- [ ] 11.1 `extension/README.md` and `extension/STORE.md`: the description, "what is sent", and Chrome's form (a friend's name and email: yes, limited). The one line on the panel and the connect page.
- [ ] 11.2 `tsc --noEmit`, the affected tests, one production build; commit on local main.
- [ ] 11.3 Founder: reload the extension, a real Chrome walk, resubmit the store listing.
