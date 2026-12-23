---
name: verify-card-charges
description: Model-check when a saved card is charged on a /book outing (pay only if it goes) - never twice, never unless it goes, never for an outing called off, only on the terms agreed. Use before finishing any change to lib/booking/hold.ts, lib/booking/booking.ts, lib/booking/card-on.ts, lib/pay/hold-api.ts, app/book/actions.ts, the /api/cron/book sweep, the Stripe refund webhook, or the booking and booking_ticket card columns, and when someone reports a double or wrong charge on an outing.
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
| `lib/booking/hold.ts` | `startSave` (StartSave), `saveCard` (SaveCard, ForgetUnkept), `settleUp` (MarkLapsed, ReadDue, Charge, WriteAnswer, ReadSpare, Forget, ClearCard), `afterChange` (ReleaseOld), `beforeChange` (CheckEdit), `beforeCancel` (CheckCancel), `refundTicket` and `bookRefunded` (Refund, WriteRefund) |
| `lib/booking/booking.ts` | `leave` (Leave), `updateBooking` (WriteEdit), `cancelBooking` (WriteCancel) |
| `lib/booking/card-on.ts` | `release` (Release, in WriteEdit and ReleaseOld), `chargesStand` (the check in WriteCancel) |
| `lib/pay/hold-api.ts` | `charge`, `forget`, `refund`: what Stripe does in Charge, Forget, Refund |
| `app/book/actions.ts` | the order of steps in `updateBookingAction`, `cancelBookingAction` |
<!-- /covered -->

Sync commit: `8bd513d0b8d9071794ceccd4ffcec3813fb0b233` (the model was last confirmed to describe the code here)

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

None are open. If you find one and leave it in the code, list it here and in `KNOWN` in `check.mjs`, with its replay as `it.fails`.

Three were found when this skill was made, and fixed. Their replays are in `replay.test.ts`, and `--breaks` takes each fix out:

1. **Charged twice.** Two card sheets finished by one person: the second card replaced the first while it was being charged.
   Now `saveCard` turns away a new card while the ticket holds a saved one (`SaveRefusesSecondCard`).
2. **Paid for an outing called off.** It was called off between Stripe's charge and `card_state` saying `paid`, and could then not be refunded.
   Now `cancelBooking` refuses, in its own transaction, while a card is paid or still to be charged (`CancelLooksInside`).
3. **Charged on other terms.** The number was lowered, and a join landed before the old cards were handed back.
   Now `updateBooking` hands them back in its own transaction (`EditReleasesInside`).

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
- `b.cancelled_at is null` in `settleUp`'s read of the cards due is in the model, but taking it out is not caught:
  `cancelBooking` now refuses while any card is still to be charged, so the two overlap. Keep it.
- Safety only: it does not show that every card is charged or removed in the end.
- Left out: `setCard` (its new time and its release share one transaction), the time in the agreed terms, a full or
  booked outing, an organizer who is not going, someone put back in by an old sheet after they stepped out, refunds made
  in Stripe's dashboard, and dues, gifts and other payments.
