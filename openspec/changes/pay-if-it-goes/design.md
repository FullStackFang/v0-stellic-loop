## Context

`/book` (openspec `group-booking`) is an outing with a price each and a number needed. A signed-in person says "I'm in" and holds a ticket (`booking_ticket`); at `need` tickets the outing is "going ahead"; the organizer books and pays the venue and is paid back by hand. An outing belongs to a person, not a group, and has no time to decide by.

Loopd Pay (openspec `group-dues` Part B, `chip-in`) charges cards on a **group's** own Stripe account (`group_pay_account`), as direct charges, with Loopd's share as an application fee. Every charge so far is made while the payer is on the page.

The look and words are fixed by `public/demo/mockups-pay-if-it-goes.html`. Its card fields are drawn by hand; the real ones are Stripe's. The mockup page itself is drawn in the current soft look; `/book` still has its older ink outlines, and this change does not restyle the rest of `/book`.

## Goals / Non-Goals

**Goals:**
- Nobody pays for an outing that does not happen, and the organizer neither fronts money nor chases it.
- A person saves a card once, in a sheet, and does nothing more.
- Every charge is made once, even when two people join at the same moment.
- Loopd's share is zero, and is one number to change later.

**Non-Goals:**
- A card on deals (`/deal`), plans on the campus map, or dues. This is `/book` only.
- Paying the venue from Loopd. The organizer still books and pays the venue; the money is in the group's account to do it with.
- Partial charges, deposits, or a price that falls as more join.
- Reminders to people who have not joined.
- Wallets (Apple Pay, Google Pay) for saving a card.

## Decisions

**D1. The money lands in a group's Stripe account, chosen on the outing.** An outing gains `pay_org_id` and `pay_loop_id`. The organizer picks from the groups they own or organize whose Loopd Pay is ready; with none, the switch offers the way to set one up. Considered: a Stripe account per person. That is a second onboarding path and a second kind of merchant for the one case, and an organizer who collects for a crew already runs a group.

**D2. A card is saved with Stripe's setup flow on that account, in a sheet.** A Checkout Session in setup mode, drawn in the page (as Chip in's window is), on the group's account, for a Stripe customer made for that person on that account. The ticket keeps the customer and the saved card's ids. The exact calls are settled by task 1.1 against Stripe's current docs before any code: this is the first time Loopd charges a card when its owner is not there. Settled (tasks 1.1, 1.2, run in the sandbox): `checkout.sessions.create({ mode: 'setup', ui_mode: 'elements', currency: 'usd', customer, return_url, metadata }, { stripeAccount })`; the page confirms it with an email; the server then retrieves the session with its SetupIntent and payment method and believes only that. The later charge is `paymentIntents.create({ amount, currency, customer, payment_method, off_session: true, confirm: true }, { stripeAccount, idempotencyKey })`; a refused card answers as a `StripeCardError` (`card_declined`, 402). Forgetting is `paymentMethods.detach`. One Stripe customer per person per account is kept in `pay_customer`. These calls live in `lib/pay/hold-api.ts`, apart from `PayApi`, so the stand-ins in existing tests are untouched. Not run: a card that needs the bank's page could not be saved without a browser; when charged later it would answer as a card error and so read "Not paid".

**D3. The words above the card form are the consent.** "Not charged now. $25 only if 6 are in by Fri 6pm." names the amount, the condition and the time. Stripe asks for the payer's agreement to a later charge; task 1.1 confirms what it requires and the sheet's words meet it. The amount and time shown are the ones charged: if the organizer changes the price, the number or the time after a card is saved, saved cards are forgotten and those people are asked to save again (D9). Stripe asks that the words cover the agreement to a later charge, when it happens and how the amount is set; the sheet's line does. The terms a card was given on (`held_cents`, `held_need`, `held_by`) are kept on the ticket and travel in the session's metadata, so a card saved while the outing was being changed is refused and forgotten.

**D4. Reaching the number charges every saved card.** The join that brings the count of tickets with a saved card to `need` marks the outing as going (`went_at`) inside its transaction, and the charges are made straight after it, one payment per ticket on the group's account, with no application fee. Each ticket's state is written from Stripe's own answer to that call: `paid` or `failed`. Nothing waits for a webhook, which the project has not registered yet.

**D5. Once only.** `went_at` is set by one statement that only one transaction can win. Each charge carries an idempotency key made of the outing and the person, and a ticket already `paid` is never charged again. If the process stops between marking and charging, the scheduled sweep (D7) finishes the tickets still waiting. As built the key also carries the saved card's id, so a person who pays again with a new card after a refusal is not answered with the old refusal. While a ticket holds a saved card, another card is turned away, so two open sheets are never two charges.

**D6. Counting.** On an outing with cards on, a ticket counts toward the number only while its card is saved. The organizer's own ticket counts without a card: they are the one being paid.

**D7. The deadline.** `decide_at` is required when cards are on and must be before the outing starts. A job that already runs every 15 minutes (`/api/cron/when`'s neighbour, chosen in task 1.3) finds outings past `decide_at` that have not gone, marks them `lapsed_at`, and forgets their saved cards at Stripe. The page also reads a passed time as lapsed at once, so nobody sees "waiting" after the time. A lapsed outing cannot go later. Task 1.3: no existing job fits (`/api/cron/when` is the poll's own), so the sweep has its own route, `/api/cron/book`, every 15 minutes with the same `CRON_SECRET` check. It also finishes charges left waiting (D5) and removes any card still held that should not be.

**D8. After it goes.** Someone who joins after `went_at` (up to `most`) pays as they join, in the same sheet, with an ordinary payment. Stepping out is closed, as it is today once an outing is booked: the organizer refunds from their page, whole, as Loopd Pay refunds dues. As built the later joiner gives the card in the same sheet and it is charged at once by the same path as everyone else's, so there is one way a card is charged.

**D9. Stepping out, and changes.** Before it goes, stepping out forgets the card at Stripe and frees the ticket, and so does the organizer changing the price, number or time, or calling the outing off. Cards given on old terms are handed back in the same transaction as the change. An outing is not called off while a card is paid or still to be charged: the organizer is told to wait, then refund. Checked by the skill `verify-card-charges`.

**D10. A failed card.** The ticket is `failed`; the person still holds it. The organizer sees "Not paid" and "Ask again", which marks the ticket so the member's page opens on "Your card did not go through" with the sheet to pay now. Nothing is retried on its own.

**D11. Fees.** `BOOK_RATE = 0` in `lib/booking/fee.ts`, used through `cardTotal` like dues and gifts. Stripe's card fee is on the group: the person is charged the price and the group receives less. The strip shows the card fee from the same published rate constants the rest of Loopd Pay uses, marked as Stripe's. Putting the fee on the member is left for later; it would change the amount named in D3.

**D12. Venmo, Zelle and cash stay.** Cards are a switch on the outing. With it off, the outing works as it does now. With it on, the pay-back ways are not shown for that outing, so there is one way to pay.

**D13. No keys, no group.** With no Stripe keys the switch reads "Coming soon", as Loopd Pay does everywhere. An outing whose group's account stops being ready keeps its tickets and shows the organizer why charging is held. Not built yet: the organizer is not told when the group's account stops being ready. Charges then fail without touching the tickets, and the sweep asks again every 15 minutes.

## Risks / Trade-offs

- [A card that saved fine is declined when charged days later] → D10. The organizer sees it at once and the person can pay in one press. The mockup shows this state.
- [A card needs the bank's own approval when charged with its owner away] → Treated as failed, with the same "pay now" path, where the bank's page can be shown.
- [Someone disputes a charge they forgot agreeing to] → The receipt names the outing; the sheet's words are the record (D3). Stripe collects losses from the group's account, as set up for Loopd Pay.
- [The count reaches the number, then a card fails, so fewer than needed have paid] → The outing has still gone: that matches today, where it goes on tickets and the organizer chases. The strip shows "5 of 6 charged".
- [Two joins at the same moment] → D5, with a test that runs them together.
- [Real money moving with nobody watching] → Sandbox only until the founder has live keys; task 6.2 clicks every path through in the sandbox first.
- [Saved cards left at Stripe after an outing ends] → Forgotten on lapse, on stepping out, and after a successful charge.

## Migration Plan

One additive migration, safe to run twice; every new column is null or false for existing outings, which behave as before. The SQL is pasted for the founder. To back out: switch cards off on outings (saved cards are forgotten), leave the columns.

## Open Questions

- The exact Stripe calls for saving a card on a connected account and charging it later, and what consent wording Stripe requires (task 1.1).
- Which existing scheduled job takes the sweep (task 1.3).
