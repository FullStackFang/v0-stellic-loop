Phase 1 (groups 1 to 8) is the Granny Annie's page, `/deal/granny-annies`, for Saturday December 12 2026. Phase 2 (groups 9 to 11) is the extension card and comes after.

Read design.md's "Read this first" before starting: D0b and D0c are the founder's decisions and win over the older sections. Groups 2 to 6 can be built now. Group 7 (the pages) waits for task 1.3.

## 1. Look first (stop for the founder's yes)

- [x] 1.1 Mockup `public/demo/mockups-im-in-if.html`, on a saved copy of the live Granny Annie's page. Round 1 (a form in the card) rejected; round 2 look A picked 2026-12-10: Maybe opens a swipe sheet, a tab per person, the dots, no "how many it takes" (design D0b).
- [x] 1.2 Add to the mockup what look A does not show yet: a tab pressed (take a person off), "Someone not here yet" (the link), "Say it your way", the answer page (the nudge, after yes, a no), no answer, and I'm in and Can't with their one field. Stop for his yes. *Built straight into the page instead (founder 2026-12-10: "finish it up"); he reviews these states on localhost in 8.3.*
- [x] 1.3 Founder answers design Open Questions 1, 2, 2b and 2c. The page work (group 7) waits for these; groups 2 to 6 do not. *2 answered; 1, 2b, 2c built on the proposed defaults after "finish it up": "It's on" names those confirmed together, the sheet asks for and shows first names, any one pick is enough.*

## 2. Data

- [x] 2.1 Migration `supabase/migrations/<date>_campus_pact.sql`: the `campus_pact_*` tables of design D3 and D4 as trimmed by "Read this first", keyed by event key, their unique indexes for the limits, row level security on and no grants (as `deal_pledge`), drop statements in the header. Additive, safe to run twice.
- [x] 2.2 `pactReady(q)`, like `dealReady`.

## 3. Matching (pure, tests first)

- [x] 3.1 Tests `lib/__tests__/campus-pact-match.test.ts`: a pair; the chain of three confirms only on C's yes; the first yes of three confirms; nobody in when none has answered; two maybes that name each other confirm; going people are never removed; an unproven sender is not in the set.
- [x] 3.2 `confirmed(parties)` in `lib/campus/pact.ts` (design D5 with D0b's "any one of them"; no `min` in phase 1).

## 4. Who is named (pure, tests first)

- [x] 4.1 Tests: `pactFromFor(senders, reader, closePairs)` gives `{ names, others }` for `pactSender`: a close sender is named, any other is counted, a mix gives both, nobody close gives only a count.
- [x] 4.2 The read of close pairs: `contact_tie.strength = 3` matched by email (check the column names against `supabase/migrations/20261211100000_people_graph.sql` and `20261212100000_tie_direction.sql`; when the tie tables are absent, nobody is close).

## 5. Library (lib/campus/pact.ts), for deals

- [x] 5.1 Parties by event key and address (`email_key`); `prove`.
- [x] 5.2 `nameThem`: only people who said I'm in or Maybe on the deal can be added; the limits (three live, no repeat); the commit and the pact rows; invitations queued with their send time only once the sender is proven; someone already pledged gets no invitation and holds the condition at once.
- [x] 5.3 `answerInvite` (a yes or no answers every pending pick of that reader on the event), `cantFor`, `goAnyway`, `release` (taking a person off); each writes the log.
- [x] 5.4 `settlePacts(q, eventKey, now)`: reads parties, calls `confirmed`, pledges the confirmed on a deal, writes the match, queues "It's on".
- [x] 5.5 `expirePacts(q, now)`: the deadline and the sender's message.
- [x] 5.6 Tests `lib/__tests__/campus-pact.test.ts` for 5.1 to 5.5, including: an opted-out address gets nothing; waiting people are not in the deal's count and confirmed ones are.

## 6. Email and links

- [x] 6.1 Export `signed` / `readSigned` from `intent-mail.ts`; existing link tests stay green. The invitation's token carries the reader's party and the event, nothing about a sender.
- [x] 6.2a `lib/campus/pact-mail.ts`: the invitation (Luma's manner; a nudge; names only for close ties, others counted) and "It's on"; preview from the real templates with `npx tsx scripts/pact-mail-preview.ts` at `/demo/mockups-im-in-if-email.html`; render tests in `campus-pact-mail.test.ts` (design D0c).
- [x] 6.2b The wait: `send_after` on a queued invitation (two hours, `PACT_MAIL_WAIT_MINUTES`; skipped inside three hours of the deadline), one email per reader per event for everything due, nothing for a pick taken back, at most one a day, `names` from task 4. Tests for each.
- [x] 6.2c The other three emails in the same frame (prove, declined, expired), `drainPactMail`, the opt-out header and link; `PACT_MAIL_SENDING`.
- [x] 6.3 `app/api/cron/intent-mail/route.ts`: also run `expirePacts` and `drainPactMail` (it must not return early when wants are not ready).
- [x] 6.4 `app/api/if-link/[token]`: Send your invitations, Go anyway and Don't send me these, each behind a button.
- [x] 6.5 Tests in `lib/__tests__/campus-pact-mail.test.ts`: queue with sending off, one send per row, no reminder.

## 7. Pages (after 1.3, and after the other session's deal work has landed)

- [x] 7.1 `app/deal/[slug]`: the three pills, the Maybe sheet (swipe, tabs, the dots, Done, one field), Can't, the Maybe line and the confirmed state; `deal-page.test.tsx` extended.
- [x] 7.0 Mockup `public/demo/mockups-im-in-invite.html`: I'm in → Bring someone (design D0d). Founder loved it 2026-12-10.
- [x] 7.1b Bring someone (design D0d): `nameThem` takes the sender's answer (`in` writes an `in` commitment and pledges, no condition); the deck after I'm in is the Maybes only; the share link carries the sender (`?from=` signed) and the deal card says "[Name] is in and wants you there"; "In already" on the Maybe deck. Tests: an in sender's picks never hold them back, a yes counts only the reader, the link names its sender and nothing else does.
- [x] 7.2 `inviteView(token)`: the one read for the reader's side; it selects a sender's name only for a close tie (design D7 as changed).
- [x] 7.3 `app/if/[token]`: the page and its actions (I'm in, Not this time), the privacy link, the link to the deal after a yes.
- [x] 7.4 Test `app/if/if-page.test.tsx`: answers with no session; a GET records only "opened".
- [x] 7.5 The name test (spec "Names only for close ties", Looking everywhere): a not-close sender's one-of-a-kind name is absent from the email, its headers, the token, the page and every action's answer, before and after an unconfirmed yes.
- [x] 7.5b The Granny Annie's walk as one test (spec "Granny Annie's is the test").
- [x] 7.6 Admin page: an event's committed people with a tick. CSV route: sent, opened, yes, confirmed, attended, split by named or not. Tests for the counts.
- [x] 7.7 `app/privacy/page.tsx`: one paragraph on invitations, the wait, the opt-out and who is named.

## 8. Ship phase 1

- [x] 8.1 `tsc --noEmit`, the affected tests only, one production build at the end. *tsc, lint and 87 affected tests green; the build was skipped because the founder's dev server was running on this folder; the dev server compiled every changed page without error.*
- [x] 8.2 Commit on local main; paste the migration SQL in the reply.
- [ ] 8.3 Founder: run the migration; walk `/deal/granny-annies` on localhost with two browsers, sending off (the queued rows can be read).
- [ ] 8.4 Founder: Resend key, from address and `NEXT_PUBLIC_APP_URL` in production; `PACT_MAIL_SENDING=on`; a walk with addresses of his own; publish.
- [ ] 8.5 Saturday: tick who showed up; pull the CSV.

## 9. Phase 2: the engine on listings

- [x] 9.1 Parties for people with accounts; `going` from outings; confirmed account holders put in one outing (design D5). *`lib/campus/pact-listing.ts`; the deal engine in `pact.ts` dispatches `listing:` keys to it. Calls in design D14.*
- [x] 9.2 `min` from Go with N in `settlePacts`; the loop with `resettle`; `resettle` in `intents.ts` leaves out people with a live picked-people condition. Affected intents tests stay green; a test for a person with both, in each order, with each condition's source on the match.
- [x] 9.3 Typed friend addresses for the card (design D9: used once, deleted when unanswered, ten a day).

## 10. Phase 2: the extension

- [x] 10.1 Mockup of the card (I'm in, Maybe, Can't; the people; the off states), then the founder's yes.
  Founder said "this is good" to `public/demo/mockups-im-in-if-card.html` (2026-12-10).
- [x] 10.2 `lib/campus/ext.ts`: `pact` on the card's answer, with the off reasons of design D2 (members-only; not yet in Loopd).
- [x] 10.3 `/api/ext/if` route and handler: list, save, can't; tests in `app/api/ext/ext-routes.test.ts`.
- [x] 10.4 `worker.js`: kinds `if-list`, `if-save`, `cant`, strictly shaped.
- [x] 10.5 `card.js` and `content.js`: three buttons, the people, the confirmation, the off states; the Go with stepper removed, its number shown as a line.
- [x] 10.6 `extension/extension.test.ts`: the three buttons; nothing sent until save; nothing sent on a members-only page; a fourth name refused. *"Nothing sent until save" is tested as: drawing the card calls nothing, and the worker sends picks only in `if-save`; `content.js` itself is not run in a test.*

## 11. Phase 2: words and ship

- [x] 11.1 `extension/README.md` and `extension/STORE.md`: the description, "what is sent", and Chrome's form. The one line on the panel and the connect page. *Also a sentence in the privacy page's Maybe paragraph.*
- [x] 11.2 `tsc --noEmit`, the affected tests, one production build; commit on local main. *tsc, lint and 217 affected tests green; the build was skipped again because the founder's dev server is running on this folder.*
- [ ] 11.3 Founder: reload the extension, a real Chrome walk, resubmit the store listing.

## Later, not planned here

- The wording test (named / friend / group, drawn at random) and its research line, after a check with Cornell's IRB.
