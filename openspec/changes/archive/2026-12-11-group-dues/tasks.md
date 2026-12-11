## Part A: dues without Stripe

## 1. Database

- [x] 1.1 Migration: `group_dues`, `group_dues_payment`, row-level security on, no public grants. Paste the SQL in the reply for the founder to run.
- [x] 1.2 `duesReady` check, used by every path (D11).

## 2. Rules (`lib/dues/dues.ts`)

- [x] 2.1 Tests first, on PGlite: who may set; range; the amount holds once someone paid; a new round; ways on and off; the handle's shape; said, confirm, mark, undo and who may; what a member sees and what a manager sees; someone who left; an assistant's access refused.
- [x] 2.2 The functions: `setDues`, `endRound`, `duesFor` (the member's view), `duesList` (the manager's view), `saidSent`, `markPaid`, `undoPaid`.
- [x] 2.3 `venmoLink(handle, cents, group, round)` as a pure function with tests.

## 3. Reminders

- [x] 3.1 Read `lib/emba/reach-send.ts` to see how a new kind is added (queue, template, email words).
- [x] 3.2 For now: a "Copy a reminder" pill on the paid list (the amount and the link to pay), to paste in the group chat. Tested on the page.
- [x] 3.3 Reminders Loopd sends itself: a Remind pill on the paid list queues a `dues_reminder` in the reach outbox for each member who has not paid or said they sent it (`lib/dues/remind.ts`, migration 20261201120000). The member's way, quiet hours, limits and stop link hold; still owed is read again at sending; once in three days. Offered only when sending is on and the migration is run.

## 4. The Money page

- [x] 4.1 Read the Next docs in `node_modules/next/dist/docs/` for the pieces used. `app/groups/[namespace]/money/page.tsx` and the inner-group twin, to match `public/demo/mockups-group-suite.html` sections 1 and 2 in the look of `app/groups/campus-look.css`: the member's card, "Sent on Venmo?", the manager's settings and list.
- [x] 4.2 `app/groups/dues-actions.ts`.
- [x] 4.3 A Money link in the group's bar, shown only when dues are ready.
- [x] 4.4 Page tests: member, manager, follower, no dues, before the migration.

## 5. Check Part A

- [x] 5.1 Run only the affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [x] 5.2 Looked at from the page tests' own output at a laptop width and a phone width (screenshots). Not yet opened on localhost against the real database: the migration has to be run first.

## Part B: Loopd Pay

## 6. Find out first

- [x] 6.1 Install the Stripe integration from the Vercel Marketplace (sandbox), pull the env, and read Stripe's current Connect documentation and the skills it installs. Decide account type and charge type so the group is the merchant; write the decision in design D7.
- [ ] 6.2 On a real phone, check the Venmo link opens the app with amount and note filled.

## 7. Build

- [x] 7.1 Migration: `group_pay_account`, the Stripe reference on a payment. Paste the SQL.
- [x] 7.2 Tests first for the fee arithmetic (D8), then the function.
- [x] 7.3 Connect: start onboarding, return, read the account's state.
- [x] 7.4 Checkout: create the session, the return page, "Finishing up".
- [x] 7.5 Webhook route: signature check, completed, refunded, once only. Tests with signed and unsigned bodies.
- [x] 7.6 Refund from the list.
- [x] 7.7 "Coming soon" with no keys.

## 8. Land

- [x] 8.1 Affected tests, eslint, `tsc --noEmit`. The real Stripe calls (account, setup link, checkout on the account, reading it back) were run against the test account. Not done: a test-mode payment clicked through on localhost, which needs the migration run and a person at the browser.
- [ ] 8.2 One production build, with no dev server running. Commit on local main (no push).
- [ ] 8.3 (Founder) Run the SQL; create the live Stripe account; ask Campus Activities about official clubs.
