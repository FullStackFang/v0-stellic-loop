## Why

A group on Loopd can collect dues from its members, but it has no way to take support from anyone else: a parent, an alum, a friend of the club. Buy Me a Coffee shows the bar: a public page, pick an amount, pay in about 15 seconds with no account. The founder's research (2026-12-10) asked for the same flow on a group, with giving monthly as the thing Loopd cares about. Loopd Pay (change `group-dues`, Part B) already connects a group to Stripe and takes a card payment, so most of the plumbing is there.

## What Changes

- **A public Chip in page per group.** Anyone with the link can open it, signed in or not. It shows the group, one line on what the money does, amount pills with a custom amount, Once or Monthly, an optional name and message, "keep me private", and a box to cover the card fee.
- **One button to Stripe's hosted checkout**, on the group's own Stripe account (the one Loopd Pay already connects). No card form is built. Back on Loopd, a thank-you screen.
- **Monthly support** is a Stripe subscription on the group's account. The supporter can stop it themselves, with no Loopd account.
- **A supporters wall** on the page: name and message of each paid, public gift. An owner or organizer can hide one.
- **A goal counted in people**, optional: "18 of 25 monthly supporters", with one line on what happens at 25.
- **The organizer's side**, on the group's Money page: switch Chip in on, set the line, the amounts and the goal; see gifts, how many give once and how many monthly, refund a gift.
- **After giving once**, the thank-you screen offers "Make it monthly".
- **Limits on the open door**: an amount range, and a cap on how many checkouts can be started for one group in a short time.
- **Pricing is tabled** (founder, 2026-12-10). Loopd's share is one named number per kind of gift (once: 0; monthly: 3%), so it can change in one place. Nothing else about the business model is decided here.
- **Not in this change**: a shop, posts, commissions, a wishlist, an embeddable widget, events sent out to other systems, other currencies, tax receipts, Loopd's own emails for receipts.

## Capabilities

### New Capabilities
- `chip-in`: the public page, giving once and monthly, the fee box, paid on Stripe's word, stopping monthly support, the wall and hiding, the people goal, the organizer's settings and list, refunds, and the limits on the open page.

### Modified Capabilities

(none. `loopd-pay` is still an open change, `group-dues`; this change adds to its code without changing what it requires.)

## Impact

- Database (the founder runs the SQL): `group_chip_in` (a group's settings), `group_chip` (one gift), `group_chip_sub` (one monthly support). `group_pay_account` is reused as it is.
- `lib/pay/api.ts` grows: a checkout that can be monthly, reading a subscription, stopping one. `lib/dues/fee.ts`: `cardTotal` takes Loopd's rate as an input.
- New `lib/chip/` (rules, with tests), a public route for the page and its thank-you screen, a section on `app/groups/[namespace]/money/`, `app/groups/chip-actions.ts`.
- `app/api/pay/webhook/route.ts` handles four more kinds of event; the founder adds them to the endpoint at Stripe.
- Look and feel: a mockup page first, for the founder to pick from, before the page is built.
- Depends on `group-dues` Part B being live for a group to take real money: its migration run and a Stripe account connected.
