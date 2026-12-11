## Context

Groups are the `emba_*` tables: a group is `(org_id, loop_id)`, roles are owner, organizer, member, follower (`lib/emba/access.ts`, `canAccessLoop` with `manage` for owners and organizers). Group pages live under `app/groups/[namespace]/` (and `/in/[slug]` for inner groups) in the campus look (`app/groups/campus-look.css`). Messages to members go through the reach outbox (`lib/emba/reach-send.ts`), which respects each member's chosen way per group and the one sending switch. Features that need a migration check the table is there first and stay quiet until it is (`there()` in `lib/campus/there.ts`). Localhost and production share one database.

Founder rules that apply: Shopify as the model; paid features shown to all and offered on press; every clickable thing is a pill; no floating text; no inner scroll; fixed-height controls; the founder runs SQL; never publish.

## Goals / Non-Goals

**Goals:**
- A club's "who has paid" list lives in Loopd whichever way the money moves.
- Paying by card is one tap and marks itself.
- Loopd never holds money and is never the party a member disputes with.
- The free half works with no outside account.

**Non-Goals:**
- Tickets, paid events, hold-until-threshold, refunds beyond a full refund of one payment. Later changes.
- Reading Venmo. Venmo offers no way to see a payment between people.
- Splitting, instalments, discounts, or different amounts per member.
- A treasurer role. Owners and organizers manage money.

## Decisions

**D1. One round of dues at a time.** `group_dues(org_id, loop_id, amount_cents, covers, round, fee_on, venmo, manual, pay, set_by, set_at, ended_at)`, one live row per group. `amount_cents` 100 to 50000. `covers` is `term`, `year` or `once`. `round` is the organizer's name for it (up to 40 characters); payments belong to a round, so starting "Fall 2027" starts a clean list and keeps the old one. Changing the amount mid-round is refused once anyone has paid: end the round and start another.

**D2. A payment is one row per member per round.** `group_dues_payment(id, org_id, loop_id, round, person_id, way, state, amount_cents, said_at, paid_at, marked_by, stripe_ref)`, unique on group, round and person. `way` is `pay`, `venmo` or `manual`. `state` is `said` (the member says they sent it on Venmo) or `paid`. No row means not paid. Loopd Pay writes `paid` from Stripe's webhook only. Venmo writes `said` by the member and `paid` by a manager. Manual writes `paid` by a manager. A manager can undo a `paid` they or another manager marked (the row is removed and the act is in the audit log); a Loopd Pay row is undone only by a refund.

**D3. The Venmo link.** The group saves its Venmo handle (letters, digits, `-` and `_`, 5 to 30). The member's pill opens `https://venmo.com/<handle>?txn=pay&amount=<dollars>&note=<group> dues, <round>`, which the Venmo app takes over on a phone. Loopd cannot tell what happened there, so on return the page asks "Sent on Venmo?" with "I sent it" and "Not yet". The exact link form is checked on a real phone before this ships (task 6.2).

**D4. Who sees what.** A member sees the dues, the ways to pay and their own state. Only owners and organizers see the list of who has paid, the count and the total. Followers see nothing about dues. A person who left the group disappears from the list; their payment row stays for the record and counts in the total.

**D5. Reminders.** "Remind" queues one message per unpaid member through the reach outbox, as a new kind beside asks and announcements, so the member's chosen way and "none" are respected and the sending switch governs it. A member is reminded at most once in three days per group, and never after they have a `said` or `paid` row. With sending off, the button says reminders are off and queues nothing.

**D6. Site only.** Every write requires a first-party sign-in (`requireFirstParty`), as reach choices do. No assistant tool reads who has paid in this change.

**D7. Loopd Pay is Stripe Connect, read from the docs before it is written.** The group's owner or organizer connects through Stripe's own hosted onboarding; Stripe verifies them and pays out to their bank. The member pays on Stripe's hosted checkout page, so Loopd builds no card form and Apple Pay and Google Pay come with it. Loopd's 3% is taken as the application fee on the payment. Which account type and charge type (so that the group, not Loopd, is the merchant a member disputes with) is decided in task 7.1 from Stripe's current documentation and the skills the integration installs, not from memory, and written here.

**D7, decided (2026-12-01, from docs.stripe.com).** The group is a connected account made with Accounts v2, with the `merchant` configuration, `dashboard: "full"`, and Stripe as both `fees_collector` and `losses_collector`, onboarded on Stripe's hosted pages through a v2 account link. A payment is a direct charge: a Checkout session made with the group's account in the `Stripe-Account` header and `payment_intent_data.application_fee_amount` holding only Loopd's 3%. So the group is the merchant a member sees and disputes with, Stripe's card fee and any dispute come out of the group's balance, and Loopd holds nothing. Payments and refunds for these charges arrive on a webhook endpoint scoped to connected accounts; a refund is made on the group's account with `refund_application_fee` so Loopd's share goes back too. Confirmed against stripe 23.2 and the test account (lib/pay/api.ts): the account can take payments when `configuration.merchant.capabilities.card_payments.status` is `active`; an event names its account in `event.account`. A payment is also settled when the member comes back from checkout, by asking Stripe about that checkout, so the page does not depend on the webhook arriving first. Not yet seen on a real device: Apple Pay and Google Pay on the hosted checkout.

**D8. The fee on top.** With `fee_on = member` (the default) the member's card total is the smallest amount for which the group receives the full dues after Stripe's card fee and Loopd's 3%. The page shows both numbers before the tap: "Pay $10.95" and "the club gets $10". With `fee_on = club` the member pays the dues and the group receives less. The arithmetic is one pure function with tests, with Stripe's rate and fixed fee as named constants.

**D9. Paid is Stripe's word.** A Loopd Pay payment is marked `paid` only when Stripe's signed webhook says the checkout completed, matched on the reference Loopd put in it. The page after checkout says "Finishing up" until then. A webhook that arrives twice writes once.

**D10. Before Stripe is set up.** With no Stripe keys in the environment, Loopd Pay shows on the Money page with "Coming soon" and cannot be switched on. With keys and no connected account for the group, its switch leads to connecting.

**D11. Works before the migration.** Until the tables are there, the Money page says dues are not set up yet and the bar shows no Money link.

## Risks / Trade-offs

- [A member says "sent" and did not] → It shows as "says sent", never as paid, until a manager confirms.
- [The treasurer's personal Venmo is exposed] → The handle is shown only to members of the group, and only inside the pay link.
- [Small dues look expensive by card] → Venmo sits beside it at no fee; the fee is shown before the tap; per-term dues are the default.
- [An unofficial group has no legal entity] → Whoever connects Stripe does so as themselves; the connect step says so in plain words before it starts.
- [Chargebacks] → D7 chooses the arrangement where the group is the merchant.
- [A university forbids outside accounts for official clubs] → Open question for the founder; the free tracked methods still work for such clubs.

## Migration Plan

One SQL file for Part A (the two dues tables, the reminder kind), run by the founder; a second for Part B (`group_pay_account`, the Stripe reference). Code is safe to deploy before either (D11, D10). To undo: drop the tables; the Money page then says "not set up yet".

## Open Questions

- May official clubs take dues outside a university account?
- Should members see "9 of 12 have paid"? This design says no (D4).
- Organizer Pro removes the 3%: built when Pro is real, not here.
