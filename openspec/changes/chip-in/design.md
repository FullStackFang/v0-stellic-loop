## Context

Loopd Pay exists (`openspec/changes/group-dues`, design D7 to D10): a group `(org_id, loop_id)` has one row in `group_pay_account` with its Stripe connected account (Accounts v2, full dashboard, Stripe collects fees and losses). A payment is a direct charge made on Stripe's hosted checkout with the group's account in the `Stripe-Account` header (`lib/pay/api.ts`). A payment is believed only after Loopd asks Stripe about that checkout (`settle` in `lib/pay/pay.ts`), prompted by the member's return or by the signed webhook (`app/api/pay/webhook/route.ts`). The fee arithmetic is `cardTotal` in `lib/dues/fee.ts`.

All of that assumes a signed-in member paying a fixed amount once. Chip in differs in three ways: the payer is anyone, the amount is theirs to choose, and it can repeat.

Founder rules that apply: mockup first and his yes before a look ships; every clickable thing is a pill; no floating text; no inner scroll; fixed-height controls; paid features shown to all; the founder runs SQL; never publish; localhost and production share one database. Pricing is tabled: this design carries no business rule beyond two named numbers.

## Goals / Non-Goals

**Goals:**
- Giving takes about 15 seconds and needs no account.
- The group is the merchant; Loopd holds no money (as in D7 of `group-dues`).
- A monthly supporter can stop without writing to anyone.
- An open page cannot be used to test stolen cards at volume or to put abuse on a group's wall.
- Reuse Loopd Pay; add no second Stripe setup.

**Non-Goals:**
- Deciding Loopd's pricing. The rates are constants.
- A shop, posts, commissions, a wishlist, a widget for other sites, events sent to other systems, other currencies, tax receipts.
- Tiers, yearly support, trials, discount codes, pausing.
- Loopd-sent receipts. Stripe's own receipt is the receipt.
- Anything an assistant can do. Site only.

## Decisions

**D1. Chip in rides on the group's Loopd Pay account.** No new account table. A group can switch Chip in on only when its `group_pay_account` row is `ready`. Settings live in `group_chip_in(org_id, loop_id, on, line, presets int[], goal_count, goal_line, set_by, set_at)`, one row per group. `line` is up to 120 characters; `presets` is three amounts in cents, default 500, 1000, 2500; `goal_count` 2 to 10000 or null. Alternative: columns on `group_dues`; refused, because a group can take support with no dues round.

**D2. The page is public and has its own address.** `/chip/[namespace]` and `/chip/[namespace]/in/[slug]` for an inner group, outside `/groups` so the signed-in layout and bar never run. It is server-rendered, reads no cookie to draw (so it can be cached briefly), and carries `robots: noindex` until the founder says otherwise. A group with Chip in off, or before the migration, answers not found. Alternative: `/groups/[namespace]/chip-in`; refused because everything under `/groups` assumes a signed-in person.

**D3. A gift is one row, written before checkout.** `group_chip(id, org_id, loop_id, kind once|monthly, gift_cents, charge_cents, cover, name, message, private, hidden, person_id null, email null, state started|paid|refunded, stripe_session, stripe_ref, sub_id null, created_at, paid_at)`. The name (up to 40), message (up to 200) and private flag are saved on the `started` row; only the row's id goes into Stripe's metadata. So nothing a stranger typed is trusted from Stripe's side, and Stripe's metadata limits never matter. `person_id` is filled when the giver happens to be signed in. `email` is what Stripe's checkout collected, shown only to owners and organizers. `started` rows older than a day are ignored everywhere and may be deleted.

**D4. Monthly is a subscription on the group's account.** Checkout in `subscription` mode with `price_data` carrying `recurring.interval = month`, and `subscription_data.application_fee_percent` from the constant. `group_chip_sub(id, org_id, loop_id, stripe_sub unique, gift_cents, state active|late|ended, stop_token unique, started_at, ended_at, paid_count, last_paid_at)`. The first payment is the `group_chip` row that started it; each later `invoice.paid` raises `paid_count` and `last_paid_at` and writes no wall row. `invoice.payment_failed` sets `late`; `customer.subscription.deleted` sets `ended`; `customer.subscription.updated` re-reads the state from Stripe. As everywhere in Loopd Pay, the event only prompts the asking: the state written is what Stripe answers.

**D4, found (2026-12-10, from docs.stripe.com).** `subscription_data.application_fee_percent` is the right field for a direct-charge subscription checkout (up to two decimals; taken from the whole invoice before Stripe's fees) and inline `price_data` with `recurring` needs no saved price. The customer is made on the group's account. A subscription checkout has no payment of its own: the first payment is reached through the checkout's invoice, read with `payments` expanded. An invoice names its subscription in `parent.subscription_details.subscription`; the first month's invoice has `billing_reason` `subscription_create` and is not counted as a renewal. `paid_count` counts an invoice once by remembering the last one (`last_invoice`). Not yet run against Stripe: the test account on this project cannot take payments (its state is restricted), so the monthly checkout call is typed and unit-tested but has not made a real session.

**D5. Paid is Stripe's word, by the same road.** `settle` is extended, not copied: it reads the checkout, and a `chip` id in the metadata routes to the chip rules, a `dues` id to the dues rules. The round-trip checks stay: the row must belong to the group that owns the account, and one Stripe payment marks one row once. The thank-you screen asks Stripe on return, so it does not wait for the webhook.

**D6. Stopping monthly support.** The thank-you screen shows a "Stop monthly support" address containing the row's `stop_token` (32 random bytes), and says to keep it. Opening it shows the group, the amount and one Stop pill; pressing it cancels the subscription at Stripe. Stripe's own customer portal was looked at first (task 1.2) and not used: its docs say to configure the portal for the platform, not a connected account, and show no session made on a connected account, so it cannot be relied on with no setup by the group. The token page is built. Either way the organizer can also stop one from the list. A supporter who lost the address asks the organizer; Stripe's receipt names the group.

**D7. The fee box.** `cardTotal(cents, feeOn, loopdRate = LOOPD_RATE)`: the rate becomes an input and dues keep their behaviour. `lib/chip/fee.ts` holds `CHIP_ONCE_RATE = 0` and `CHIP_MONTHLY_RATE = 0.03`, and `BILLING_RATE = 0.007` for Stripe's own subscription fee. Stripe's pricing page gives 0.7% of billing volume, and its Connect fee table puts it on the connected account when Stripe collects fees, as here; the page does not say that a connected account is charged exactly 0.7%, so the number is the published one, not a confirmed one. With the box ticked the charge is the smallest amount from which the group receives the gift; unticked, the giver pays the gift and the group receives less. The button always shows the exact charge. The box's default is a look decision for the mockup.

**D8. Limits on the open door.** Amount between $1 and $500. Starting a checkout is refused when the group already has 20 `started` rows from the last ten minutes that were never paid: that is the shape of card testing, and counting rows needs no new service. Stripe's hosted checkout brings its own card-testing defences. Bot detection (Vercel BotID) is the next step if this proves too blunt; not built now.

**D9. The wall.** Rows that are `paid`, not `private`, not `hidden`, newest first, twenty at most. A blank name shows as "Someone". A private gift still counts in totals and the goal. An owner or organizer hides or shows a row from the Money page. Text is drawn as text; links in a message are not made clickable.

**D10. The goal counts people.** `goal_count` against the number of `group_chip_sub` rows in state `active`. `late` does not count. No money is held back and nothing is charged or refunded when the goal is met: it is a number and a line.

**D11. The organizer's side sits on Money.** One more section under dues: the switch, the line, the three amounts, the goal, the page's address with a copy pill, then the list (date, name, amount, once or monthly, state, email) with Hide, Refund, and Stop on a monthly one, and two counts: gave once, give monthly. Managing is `canAccessLoop(..., 'manage')`, as for dues.

**D12. Refunds.** A full refund of one payment, by the existing `api.refund`. The row becomes `refunded` and leaves the wall. A refund made from the group's Stripe dashboard does the same through `charge.refunded`. Refunding does not stop a subscription; Stop does.

**D13. Before it is ready.** With no Stripe keys, or before the migration (`there()`), the Money page shows Chip in as coming soon and the public address answers not found. Code is safe to deploy before the SQL is run.

**D15. Giving happens in a window, card form included (founder, 2026-12-10: "i don't want to redirect to a page perhaps it should just be a modal").** The open page is the group's name, its line, one Chip in button and the wall. The button opens a native `<dialog>` with three steps: what to give, paying, the thank-you. Paying is a Checkout Session with `ui_mode: 'elements'` on the connected account (`PayApi.windowCheckout`), drawn in the window with `@stripe/react-stripe-js/checkout` (`CheckoutElementsProvider`, `PaymentElement`, `ExpressCheckoutElement`, `useCheckoutElements`) and Stripe.js loaded with the platform's publishable key and `stripeAccount`. Pay is Loopd's own button: `checkout.confirm({ email, redirect: 'if_required' })`, so a card never leaves the page; a bank that needs its own page comes back to `?paid={CHECKOUT_SESSION_ID}` and the page opens the thank-you. After Stripe's yes the window asks the server, which asks Stripe (D5), before it says thank you. Stripe has no one-line card field in this mode, so the pay step is taller than the mockup's. The window sends no fee box, no private box, and the pages neither set nor show the goal: the rules and the table keep all three for later. Apple Pay and Google Pay need the site's domain registered on each connected account (`payment_method_domains`): not done, so on a group's account they may not show until it is.

**D14 (superseded by D15 for the open page). The look is picked from a mockup.** `public/demo/mockups-chip-in.html`: the supporter page on a phone and a laptop in two or three directions, each opened in its interesting state (an amount picked, a wall with gifts, the goal partly filled), plus the thank-you screen and the Money section. The page and the Money section are built after the founder picks. The rules, tables, Stripe calls and webhook do not wait for it.

## Risks / Trade-offs

- [The stop address is lost] → The organizer can stop it; Stripe's receipt names the group. Loopd-sent email with the address is a later change.
- [Card testing through an open amount] → D8, and Stripe's own checkout defences. Watch `started` against `paid` per group.
- [Abuse on the wall] → Only paid gifts show; Hide; private by choice; no links.
- [An unofficial club connects as a person, so gifts are that person's income and not tax-deductible] → The page never says "tax-deductible" and Chip in is called support, not charity. The connect step already says who is connecting.
- [Subscription events arrive out of order or twice] → Every handler re-reads the subscription from Stripe and writes what it finds.
- [The founder must add event kinds to the Stripe endpoint] → Until he does, monthly support still starts (the return settles it) but renewals, late and ended are not seen. Listed in the founder's steps.
- [Billing's fee differs from 0.7%] → Checked in 1.1; it is one constant.

## Migration Plan

One SQL file, additive and safe to run twice, pasted in the reply for the founder to run: the three tables with row-level security on and no public grants. Rollback: drop the three tables; Chip in then shows as coming soon and the public address answers not found. The founder also adds `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated` and `customer.subscription.deleted` to the connected-accounts webhook endpoint at Stripe.

## Open Questions

- Is the fee box ticked by default? Decided at the mockup.
- Should the page be indexable by search engines once a group shares it?
- Pricing, all of it: tabled by the founder on 2026-12-10.
