---
name: verify-card-charges
description: Model-check when a saved card is charged on a /book outing (pay only if it goes) - never twice, never unless it goes, never for an outing called off, only on the terms agreed. Use before finishing any change to lib/booking/hold.ts, lib/booking/booking.ts, lib/pay/hold-api.ts, app/book/actions.ts, the /api/cron/book sweep, the Stripe refund webhook, or the booking and booking_ticket card columns, and when someone reports a double or wrong charge on an outing.
---

# Verify the card charges

An outing on `/book` can ask for a card. I'm in saves the card, the join that reaches the number charges every saved
card, and nobody pays if the time passes first. Each step is its own database transaction or Stripe call, so other
requests can land between any two. `CardCharges.tla` is a small model of those steps; TLC tries every order of them.

| Promise (name in the model) | If it breaks |
|---|---|
| `OncePerPerson`: nobody has two payments standing for one outing | a person pays twice |
| `OnlyIfItGoes`: nobody is charged unless the number was reached, and never once the time is marked as passed | a person pays for nothing |
| `NobodyPaysForCalledOff`: a called-off outing has no payment standing | a person pays for nothing, and Loopd refuses to refund it |
| `OnAgreedTerms`: the price charged is the one shown, and as many were in as the sheet said | a charge the person can rightly dispute |

## 1. Does your change touch it?

Yes, if it changes a covered function, or adds code that writes `went_at`, `lapsed_at`, `cancelled_at`, `price_cents`,
`need`, `card_state`, `stripe_card`, `stripe_pay`, `held_*` or `left_at`, or that calls `HoldApi`.

<!-- covered -->
| File | Functions, and their actions in the model |
|---|---|
| `lib/booking/hold.ts` | `startSave` (StartSave), `saveCard` (SaveCard, ForgetUnkept), `settleUp` (MarkLapsed, ReadDue, Charge, WriteAnswer, ReadSpare, Forget, ClearCard), `release` through `afterChange` (ReleaseOld), `beforeChange` (CheckEdit), `beforeCancel` (CheckCancel), `refundTicket` and `bookRefunded` (Refund, WriteRefund) |
| `lib/booking/booking.ts` | `leave` (Leave), `updateBooking` (WriteEdit), `cancelBooking` (WriteCancel) |
| `lib/pay/hold-api.ts` | `charge`, `forget`, `refund`: what Stripe does in Charge, Forget, Refund |
| `app/book/actions.ts` | the order of steps in `updateBookingAction`, `cancelBookingAction` |
<!-- /covered -->

Sync commit: `0e43b9708727f479870f82130d4410e2d32c30f2` (the model was last confirmed to describe the code here)

## 2. Make the model say what your code now does

Change the model from the code, before running anything. Each action is one transaction, one statement outside a
transaction, or one Stripe call:

- Two steps now in one transaction: join their actions. One step split in two: split the action.
- A check added, moved or removed: do the same in the action. The constants in `current.cfg` are the checks that have a
  switch already; set one to `FALSE` if your code no longer makes that check.
- New code that writes the columns above: a new action, added to `Next`.

If the model needs no change, say why in your report.

## 3. Run it

From the repository root:

```sh
node .claude/skills/verify-card-charges/check.mjs            # the code as it is
node .claude/skills/verify-card-charges/check.mjs --breaks   # takes out one check at a time; each must be caught
```

Each took 1 to 2 minutes on a busy laptop. The first run fetches TLC 1.7.4 and, on Windows on ARM, a portable Java 21
into `~/.cache/verify-card-charges`, both checked by hash; elsewhere it needs `java` 11 or later on the path, or
`VERIFY_JAVA`. Run `--breaks` whenever you changed the model: a model that cannot fail proves nothing.

- `HOLDS`: no order of steps in that scenario breaks the promise.
- `KNOWN`: a finding listed below, still in the code.
- `BROKEN`: a new way to break a promise. The steps are printed, each with what it changed.
- `MISSED`: a break or a known finding that no longer shows. The code was fixed, or the model lost something.
- `STALE` (exit 2): covered code changed after the sync commit, committed or not. Until step 2 is done the result is about the old code.

## 4. Read a BROKEN

Read it with the pstack `/statechart` skill, on the `CardCharges.tla` and `run.cfg` in the folder the run prints: it
tells the shortest path in plain words. If it cannot run here, use the printed steps.

Then find out whether it is real. Add the steps as a test in `replay.test.ts`, one call per action, and run it:

```sh
npx vitest run .claude/skills/verify-card-charges/replay.test.ts --maxWorkers=3
```

- The test shows the wrong charge: a real bug. Fix the code, or report it. Do not loosen the promise.
- A step cannot happen in the code: the model is wrong. Name the line that prevents it, and add that to the action.

## Known findings

All three are in the code at the sync commit. The model finds each; `replay.test.ts` shows each on the real code with a
stand-in for Stripe, as `it.fails`.

1. **Charged twice** (`OncePerPerson`). Alex opens the card sheet in two tabs and finishes both. The first card is saved
   and its charge begins. Before the answer is written, `saveCard` lets the second card replace the first, because it
   only stops when the ticket is paid or the card is the same. The second card has its own idempotency key, so Stripe
   charges it too. The ticket shows one payment. A lost answer from Stripe leads to the same place.
   Closed by: `saveCard` turning away a new card while the ticket holds a saved one (`SaveRefusesSecondCard`).
2. **Paid for an outing called off** (`NobodyPaysForCalledOff`). A charge is made, and before `card_state` says `paid`
   the organizer calls it off: `beforeCancel` looks only for `paid`. The outing is then "gone", so `refundTicket`
   refuses, and the sweep does not look at it. If Stripe's answer was lost, the ticket never says there was a payment.
   Closed by: `cancelBooking` refusing, in its own transaction, while the outing has gone and any ticket is `saved` or `paid` (`CancelLooksInside`).
3. **Charged on other terms** (`OnAgreedTerms`). Alex gives a card for "only if 4 are in". The organizer lowers the
   number to 3. `updateBooking` commits, and Priya's join lands before `afterChange` hands Alex's card back. Three are in,
   it goes, and Alex is charged.
   Closed by: handing old cards back, and checking `went_at`, in `updateBooking`'s own transaction (`EditReleasesInside`).

### When the code is fixed

Set that constant to `TRUE` in `current.cfg`, remove its line from `KNOWN` in `check.mjs`, turn its `it.fails` into `it`,
and delete it from this list. If you fixed it another way, change the action to match your fix instead.

## 5. Finish

Move the sync commit forward only after you have confirmed that the model describes the code at that commit: every covered
function read against its action, and both commands as expected. Commit the code first, then write its hash above. For
changes that skipped this skill, use pstack's `/maintain-formal-verification-skill`.

## What a pass does not cover

- Bounds: one outing; at most two people besides the organizer; at most two cards, two overlapping runs of `settleUp` and
  one edit. The scenarios are `SCENARIOS` in `check.mjs`: two sheets with refunds; two people joining together; a
  call-off with refunds; an edit with one run of `settleUp`. An edit and a call-off are never in the same run.
- Taken as given: Postgres row locks; Stripe answers a repeated key with the first answer (it keeps keys for at least 24
  hours, so a charge retried later than that is not covered); a removed card cannot be charged.
- `b.cancelled_at is null` in `settleUp`'s read of the cards due is in the model, but taking it out is not caught: finding 2
  hides it today, and closing finding 2 makes it unnecessary. Keep it.
- Safety only: it does not show that every card is charged or removed in the end.
- Left out: `setCard` (its new time and its release share one transaction), the time in the agreed terms, a full or
  booked outing, an organizer who is not going, someone put back in by an old sheet after they stepped out, refunds made
  in Stripe's dashboard, and dues, gifts and other payments.
