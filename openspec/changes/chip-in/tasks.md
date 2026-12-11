## 1. Find out first

- [x] 1.1 Read Stripe's current docs for a subscription made by Checkout on a connected account as a direct charge (`subscription_data.application_fee_percent`, `price_data.recurring`), and Stripe Billing's fee. Write what was found into design D4 and D7.
- [x] 1.2 Find out whether Stripe's customer portal opens on a connected account for such a subscription with no setup by the group. Write the answer into design D6 and pick the portal or the stop-token page.
- [x] 1.3 Check whether pages outside `/groups` can read a group by its namespace without the signed-in layout (how `app/deal/[slug]` and `app/e/[token]` do it), and read the Next docs in `node_modules/next/dist/docs/` for the pieces used.

## 2. The look (stops for the founder)

- [x] 2.1 (picked 2026-12-10: one page, one Chip in button, giving in a window; design D15) `public/demo/mockups-chip-in.html`: the supporter page on a phone and a laptop in two or three directions, each open in its interesting state (amount picked, wall with gifts, goal partly filled), the thank-you screen with "Make it monthly", and the Chip in section of Money. Screenshot-check it, hand over the address, and wait for the pick. Section 6 does not start before it.

## 3. Database

- [x] 3.1 Migration: `group_chip_in`, `group_chip`, `group_chip_sub`; row-level security on, no public grants; additive and safe to run twice. Paste the SQL in the reply for the founder to run.
- [x] 3.2 `chipReady` check (`there()`), used by every path (D13).

## 4. Rules (`lib/chip/`)

- [x] 4.1 Tests first for the fee: `cardTotal` with a rate input (dues unchanged), once at 0, monthly at 3% plus Billing's fee, ticked and unticked. Then the change to `lib/dues/fee.ts` and `lib/chip/fee.ts`.
- [x] 4.2 Tests first, on PGlite: who may set; on needs a ready account; the amount range; text lengths; the burst limit; what the public page reads (wall order, private, hidden, "Someone", the goal count); what a manager reads and what a member does not; an assistant refused.
- [x] 4.3 The functions: `setChipIn`, `chipPage` (public), `chipList` (manager), `startChip`, `hideChip`.
- [x] 4.4 `lib/pay/api.ts`: checkout takes a monthly mode and a fee percent; read a subscription; stop a subscription. Written and type-checked against stripe 23.2.
- [x] 4.4b Run each new call once against a Stripe test account that can take payments. The one on this project is restricted, so none could be run on 2026-12-10. Run on 2026-12-10 against the test group "Extreme Cheapskates", through the window: the one-time checkout, the monthly checkout, reading the session, and stopping a subscription. Not yet run: a refund. The refund ran on 2026-12-11 too: every call has now run against the test group.
- [x] 4.5 Tests first, then `settle` routes a checkout to chip or dues by its metadata; once only; a checkout on another group's account marks nothing.
- [x] 4.6 Tests first, then the subscription states: renewed, late, ended, re-read from Stripe; `stopChip` by token and by a manager; a wrong token.
- [x] 4.7 Tests first, then `refundChip`, and `refunded` covering a gift.

## 5. Webhook

- [x] 5.1 `app/api/pay/webhook/route.ts`: `invoice.paid`, `invoice.payment_failed`, `customer.subscription.updated`, `customer.subscription.deleted`. Tests with signed and unsigned bodies, and the same event twice.

## 6. Pages (after the founder's pick)

- [x] 6.1 The public page and its inner-group twin, to match the picked mockup: amounts, Once or Monthly, name, message, private, the fee box, the exact charge on the button, the wall, the goal. Not found when off.
- [x] 6.2 The thank-you screen: settles on return, "Finishing up" if Stripe is not yet sure, "Make it monthly" after a gift given once, the stop address after a monthly one.
- [x] 6.3 The stop page (or the hand-off to Stripe's portal, per 1.2).
- [x] 6.4 The Chip in section on Money: switch, line, amounts, goal, address with a copy pill, list with Hide, Refund and Stop, the two counts; "Coming soon" with no keys.
- [x] 6.5 `app/groups/chip-actions.ts` and the public page's own actions.
- [x] 6.6 Page tests: signed out, off, before the migration, manager, member, the burst refusal shown.

## 7. Land

- [x] 7.1 Only the affected tests with `--maxWorkers=3`, eslint, `tsc --noEmit`.
- [ ] 6.7 Register the site's domain on each group's Stripe account when it is set up (`payment_method_domains`), so Apple Pay and Google Pay show in the window.
- [x] 7.2 A test-mode gift, once and monthly, clicked through on localhost, then stopped and refunded. Needs the migration run. Done on 2026-12-10: once, monthly, and the stop link. Left: Hide, Refund and Stop from the Money card, which need a signed-in organizer. On 2026-12-11 Hide, Show, Refund (and a second refund refused) and Stop ran as the organizer against the test group, each checked at Stripe.
- [x] 7.3 One production build, with no dev server running. Commit on local main (no push). Built on 2026-12-11 with no dev server running: it passes.
- [ ] 7.4 (Founder) Run the SQL; add the four event kinds to the connected-accounts endpoint at Stripe. The SQL is run.
