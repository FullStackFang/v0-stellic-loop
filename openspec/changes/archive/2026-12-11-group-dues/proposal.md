## Why

The pitch says groups run their money through Loopd, and one of the three things the pilot must prove is that clubs collect dues here. Today there is no money anywhere in the app. Clubs collect on Venmo and keep a list by hand. The founder's direction (2026-12-01): model the organizer side on Shopify, where the built-in way to pay is the easy default and other ways sit beside it. Mockup approved: `public/demo/mockups-group-suite.html`, sections 1 and 2.

## What Changes

- **A group can have dues.** An owner or organizer sets an amount, what it covers (a term, a year, or once) and a name for the round ("Spring 2027"). No dues is the default.
- **Three ways to be paid, each switched on by the group.**
  - **Loopd Pay**: card, Apple Pay and Google Pay through Stripe, paid out to the group's own Stripe account. Marks itself paid. Loopd earns 3% here and nowhere else.
  - **Venmo**: free. Loopd opens Venmo with the amount and a note filled in. The member says they sent it; an owner or organizer confirms.
  - **Zelle or cash**: free. An owner or organizer marks who has paid.
- **A Money page on every group.** A member sees what is owed, the ways to pay, and their own state. An owner or organizer also sees who has paid, confirms, and reminds.
- **Reminders** go out the way each member chose for that group, at most once every three days, to those who have not paid.
- **The card fee** on Loopd Pay is added on top for the member by default, so the group receives the full amount. The group can choose to absorb it.
- **Nothing here can be done by an assistant.** Money is set, paid, confirmed and reminded on the site only.
- Loopd never holds a group's money.

## Capabilities

### New Capabilities
- `group-dues`: setting dues, the free ways to pay, saying and confirming a payment, who has paid, who may see it, and reminders.
- `loopd-pay`: connecting a group to Stripe, paying by card, the fee, marking paid from Stripe's own word, refunds, and what happens before Stripe is set up.

### Modified Capabilities

(none)

## Impact

- Database (the founder runs the SQL): `group_dues`, `group_dues_payment`, `group_pay_account`, and a reminder kind in the reach outbox.
- New `lib/dues/` (rules, with tests), `app/groups/[namespace]/money/` and its inner-group twin, `app/groups/dues-actions.ts`, one link in the group's bar.
- Loopd Pay adds the Stripe integration from the Vercel Marketplace (a Stripe sandbox on the project, then the founder's live Stripe account), a webhook route, and a Stripe-hosted checkout page. No card form is built.
- Part A (dues, Venmo, cash, the list, reminders) ships without Stripe. Part B (Loopd Pay) follows; until it is set up its switch shows "Coming soon".
- Open for the founder: whether official Cornell clubs may take dues outside a university account. It does not block building.
