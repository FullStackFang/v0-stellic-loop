## 1. Find out first

- [x] 1.1 Read Stripe's current docs for saving a card on a connected account (Checkout in setup mode, drawn in the page), charging it later with its owner away as a direct charge, the consent wording Stripe requires, and removing a saved card. Write the calls and the wording into design D2 and D3.
- [x] 1.2 Run each new call once against the sandbox group: save a card, charge it later, a card that declines later (Stripe's test card for that), a card that needs the bank's page, forget a card. Note what each answers.
- [x] 1.3 Read the scheduled jobs under `app/api/cron/` and pick the one that takes the deadline sweep. Write it into design D7.
- [x] 1.4 Read the Next docs in `node_modules/next/dist/docs/` for the pieces the sheet and its actions use.

## 2. Database

- [x] 2.1 Migration: `booking` gains card on, `pay_org_id`, `pay_loop_id`, `decide_at`, `went_at`, `lapsed_at`; `booking_ticket` gains the Stripe customer, saved card, payment, card last four and a card state. Row-level security unchanged; additive and safe to run twice. Paste the SQL in the reply for the founder to run.
- [x] 2.2 A readiness check (`there()`) used by every new path, so the pages work before the migration is run.

## 3. Rules (`lib/booking/`, `lib/pay/`)

- [x] 3.1 Tests first, then `lib/booking/fee.ts`: `BOOK_RATE = 0`, the charge, the card fee and what lands, through `cardTotal`.
- [x] 3.2 `lib/pay/api.ts`: save a card, charge a saved card (with an idempotency key), forget a card. Typed against the installed `stripe`.
- [x] 3.3 Tests first, on PGlite with a stand-in Stripe: switching cards on (own group, ready, decide-by before the start, no keys, someone else's group); then the function.
- [x] 3.4 Tests first, then saving a card at I'm in: a ticket only once the card is saved; what counts; the sheet closed leaves nothing.
- [x] 3.5 Tests first, then going: the join that reaches the number charges every saved card once; two joins at once; a decline leaves the rest charged; no application fee; a later joiner pays as they join.
- [x] 3.6 Tests first, then the deadline: lapsed on read, swept by the job, cards forgotten, no I'm in after, never goes later; a sweep that finishes charges left waiting (design D5).
- [x] 3.7 Tests first, then stepping out, a change to price, number or time, and calling off: cards forgotten, counts fall.
- [x] 3.8 Tests first, then Ask again, paying after a failure, and a whole refund by the organizer.
- [x] 3.9 `bookingView` and the organizer's rows carry the card states; a member reads only their own.

## 4. Webhook and job

- [x] 4.1 `app/api/pay/webhook/route.ts`: a refund made at Stripe marks the ticket refunded. Test with a signed body, twice.
- [x] 4.2 The sweep in the job picked in 1.3, with its test.

## 5. Pages (`app/book/`)

- [x] 5.1 The card sheet: the consent words, Stripe's card form, "Save my spot"; waits use SeatsSmall and SeatsWord.
- [x] 5.2 The member's states to match the mockup: I'm in with the promise, you're in and card saved with Step out, it's on and charged, it did not go, your card did not go through.
- [x] 5.3 The organizer's form: the switch, the group to pay, the time to decide by; "Coming soon" with no keys; the way to set Loopd Pay up with no ready group.
- [x] 5.4 The organizer's rows and strip to match the mockup, with Ask again and Refund (pressed twice, as on Money).
- [x] 5.5 With cards on, Venmo, Zelle and cash are not shown.
- [x] 5.6 Page tests: signed out, before the migration, cards off unchanged, each member state, the organizer's page, a member who is not the organizer.

## 6. Land

- [x] 6.1 Only the affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [x] 6.2 In the sandbox on localhost: an outing that goes with one declined card, Ask again and pay, a refund; an outing that lapses; stepping out; a price change. Check each at Stripe. Needs the migration run.
- [x] 6.3 Compare with `public/demo/mockups-pay-if-it-goes.html` on a phone width and a laptop width and fix what differs.
- [ ] 6.4 One production build, with no dev server running. Commit on local main (no push).
